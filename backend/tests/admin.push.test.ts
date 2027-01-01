// Tests the push message that admins get for a new report (FR-DR-06). Nothing is really sent.

import { beforeEach, expect, it, jest } from '@jest/globals';
import { notifyAdmins } from '../src/modules/incidents/incident.notifications';

const mockQuery = jest.fn<(sql: string) => Promise<unknown>>();
const mockSendPush = jest.fn<(...values: unknown[]) => Promise<void>>();

jest.mock('../src/config/db', () => {
  const query = (sql: string): Promise<unknown> => mockQuery(sql);
  const nothing = async (): Promise<void> => undefined;
  const connection = {
    query,
    beginTransaction: nothing,
    commit: nothing,
    rollback: nothing,
    release: (): void => undefined,
  };
  return { pool: { query, getConnection: async (): Promise<unknown> => connection } };
});
jest.mock('../src/modules/emergency-alerts/push.service', () => ({
  sendPush: (...values: unknown[]): Promise<void> => mockSendPush(...values),
}));

const DEVICES = [
  { token: 'old', platform: 'Web' },
  { token: 'new', platform: 'Web' },
];

// The push is sent in the background, so the test waits a moment for it.
const waitForPush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

beforeEach(() => {
  mockSendPush.mockReset().mockResolvedValue(undefined);
  mockQuery
    .mockReset()
    .mockImplementation(async (sql) =>
      sql.includes('user_devices') ? [DEVICES] : [{ insertId: 1 }],
    );
});

it('sends the report name to every device of the admins', async () => {
  await notifyAdmins(5, 'House on fire', 1);
  await waitForPush();

  expect(mockSendPush).toHaveBeenCalledTimes(2);
  expect(mockSendPush).toHaveBeenCalledWith(DEVICES[1], 'House on fire', 'New incident report');
  const search = mockQuery.mock.calls.find(([sql]) => sql.includes('user_devices'));
  expect(search?.[0]).toContain("UserType = 'Administrator'"); // Not civilians
});

it('still reaches the other devices, and never throws, when one fails', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockSendPush.mockRejectedValueOnce(new Error('Old device.'));

  await expect(notifyAdmins(5, 'House on fire', 1)).resolves.toBeUndefined();
  await waitForPush();
  expect(mockSendPush).toHaveBeenCalledTimes(2);
  log.mockRestore();
});
