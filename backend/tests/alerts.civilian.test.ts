// Tests who gets an emergency alert, and when it is saved (US-AN-002, US-AN-003).
// The database is replaced with a pretend one, so nothing real is touched.

import { beforeEach, expect, it, jest } from '@jest/globals';
import { alertCivilians } from '../src/modules/emergency-alerts/alert.service';
import {
  findNearbyCivilians,
  getAlertRadius,
} from '../src/modules/emergency-alerts/civilian.service';

type Query = (sql: string, values?: unknown[]) => Promise<unknown>;
const mockQuery = jest.fn<Query>();
const mockSave = jest.fn<Query>(); // The queries that save the alert
const mockDeliver = jest.fn<(alert: unknown, civilians: number[]) => Promise<void>>();

jest.mock('../src/config/db', () => ({
  pool: {
    query: (sql: string, values?: unknown[]): Promise<unknown> => mockQuery(sql, values),
    getConnection: async (): Promise<unknown> => ({
      query: (sql: string, values?: unknown[]): Promise<unknown> => mockSave(sql, values),
      beginTransaction: jest.fn(),
      commit: jest.fn(),
      rollback: jest.fn(),
      release: jest.fn(),
    }),
  },
}));
jest.mock('../src/modules/emergency-alerts/delivery.service', () => ({
  deliverAlert: (alert: unknown, civilians: number[]): Promise<void> =>
    mockDeliver(alert, civilians),
}));
jest.mock('../src/modules/emergency-alerts/read.service', () => ({ getReadAlertIds: jest.fn() }));

const FLOOD = {
  name: 'Colombo Flood',
  type: 'Flood',
  severity: 'High',
  latitude: 6.9271,
  longitude: 79.8612,
};

// Sets what the pretend database answers: the distance, the people nearby, the disaster.
function answer(radius: number | null, civilians: number[] = []): void {
  mockQuery
    .mockResolvedValueOnce([[{ hasLocation: 1, radius }]])
    .mockResolvedValueOnce([civilians.map((id) => ({ id }))])
    .mockResolvedValueOnce([[FLOOD]]);
}

beforeEach(() => {
  mockQuery.mockReset();
  mockDeliver.mockReset().mockResolvedValue(undefined);
  // No alert is saved yet, and the new one gets ID 9.
  mockSave
    .mockReset()
    .mockImplementation(async (sql) => (sql.startsWith('INSERT') ? [{ insertId: 9 }] : [[]]));
});

it('explains why there is no alert distance', async () => {
  mockQuery.mockResolvedValueOnce([[]]);
  await expect(getAlertRadius(7)).rejects.toMatchObject({ statusCode: 404 });

  mockQuery.mockResolvedValueOnce([[{ hasLocation: 0, radius: 5000 }]]);
  await expect(getAlertRadius(7)).rejects.toThrow('no location');

  answer(null);
  await expect(getAlertRadius(7)).rejects.toThrow('No alert distance is set');
});

it('searches with the disaster and its distance in meters', async () => {
  mockQuery.mockResolvedValueOnce([[{ id: 1 }, { id: 13 }]]);

  expect(await findNearbyCivilians(7, 5000)).toEqual([1, 13]);
  expect(mockQuery.mock.calls[0][1]).toEqual([7, 5000]);
});

it('alerts the civilians nearby with all the needed details', async () => {
  answer(5000, [1, 13]);

  expect(await alertCivilians(7, 2)).toMatchObject({ saved: true, civilians: 2 });

  const [alert, civilians] = mockDeliver.mock.calls[0];
  expect(civilians).toEqual([1, 13]);
  const { message } = alert as { message: string };
  // The type, severity, location, safety advice and hotline.
  for (const part of ['Flood', 'High', '6.9271, 79.8612', 'Safety:', '117']) {
    expect(message).toContain(part);
  }
});

it('saves nothing when nobody is near', async () => {
  answer(5000, []);
  expect(await alertCivilians(7, 2)).toMatchObject({ saved: false, civilians: 0 });
  expect(mockSave).not.toHaveBeenCalled();
});

it('does not send the same alert twice', async () => {
  answer(5000, [1]);
  mockSave.mockResolvedValue([[{ NF_ID: 9 }]]); // This disaster already has an alert

  expect(await alertCivilians(7, 2)).toMatchObject({ saved: false });
  expect(mockDeliver).not.toHaveBeenCalled();
});

it('never throws, so the report stays verified when the alert fails', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockQuery.mockRejectedValue(new Error('The database is off.'));

  expect(await alertCivilians(7, 2)).toMatchObject({ saved: false });
  log.mockRestore();
});
