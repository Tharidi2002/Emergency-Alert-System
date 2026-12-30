// Tests that every delivery is recorded, also when it fails (US-AN-003). Nothing real is touched.

import { beforeEach, expect, it, jest } from '@jest/globals';
import { deliverAlert, getDeliveries } from '../src/modules/emergency-alerts/delivery.service';

const mockDatabase = jest.fn<() => Promise<unknown>>();
const mockAudit = jest.fn<(sql: string, values: unknown[]) => Promise<unknown>>();
const mockSendPush = jest.fn<(device: unknown) => Promise<void>>();

jest.mock('../src/config/db', () => ({ pool: { query: (): Promise<unknown> => mockDatabase() } }));
jest.mock('../src/modules/module07/config/audit-db', () => ({
  auditPool: {
    query: (sql: string, values: unknown[]): Promise<unknown> => mockAudit(sql, values),
  },
}));
jest.mock('../src/modules/emergency-alerts/push.service', () => ({
  sendPush: (device: unknown): Promise<void> => mockSendPush(device),
}));

const alert = { id: 9, disasterId: 7, message: 'Flood.' };

// Sends the alert, and returns [person, worked, reason] for each saved row.
async function deliver(civilians: number[]): Promise<unknown[][]> {
  await deliverAlert(alert, civilians, 2);
  const rows = (mockAudit.mock.calls[0][1] as unknown[][][])[0];
  return rows.map((row) => [row[3], row[5], JSON.parse(row[4] as string).reason]);
}

beforeEach(() => {
  mockAudit.mockReset().mockResolvedValue([[]]);
  mockSendPush.mockReset().mockResolvedValue(undefined);
  mockDatabase.mockReset().mockResolvedValue([
    [
      { userId: 1, token: 'old' },
      { userId: 1, token: 'new' },
    ],
  ]);
});

it('records who got the alert, and who has no device', async () => {
  expect(await deliver([1, 13])).toEqual([
    ['1', true, null],
    ['13', false, 'This person has no registered device.'],
  ]);
});

it('counts as sent when one of the devices works', async () => {
  mockSendPush.mockRejectedValueOnce(new Error('Old device.'));
  expect(await deliver([1])).toEqual([['1', true, null]]);
});

it('records the reason when no device works', async () => {
  mockSendPush.mockRejectedValue(new Error('Firebase is not working.'));
  expect(await deliver([1])).toEqual([['1', false, 'Firebase is not working.']]);
});

it('shows the admin the name, the reason and if it was read', async () => {
  const triedAt = '2026-12-30T08:36:00Z';
  mockAudit.mockResolvedValue([
    [{ userId: '13', sent: 0, reason: 'No device.', wasRead: 1, triedAt }],
  ]);
  mockDatabase.mockResolvedValue([[{ id: 13, username: 'jane' }]]);

  expect(await getDeliveries(7)).toEqual([
    { userId: 13, username: 'jane', sent: false, reason: 'No device.', read: true, triedAt },
  ]);
});
