import request from 'supertest';
import type { RowDataPacket } from 'mysql2/promise';
import { app } from '../src/app';
import { closeDatabase, executeDatabaseQuery } from '../src/config/db';

const communicationEndpoints = [
  ['POST', '/api/m08/disasters/1/chat/messages'],
  ['GET', '/api/m08/disasters/1/chat/messages'],
  ['POST', '/api/m08/announcements'],
  ['GET', '/api/m08/announcements'],
  ['POST', '/api/m08/announcements/1/read'],
  ['GET', '/api/m08/notifications'],
  ['POST', '/api/m08/devices'],
  ['DELETE', '/api/m08/devices/1'],
] as const;

jest.mock('../src/config/db', () => ({
  ...jest.requireActual('../src/config/db'),
  closeDatabase: jest.fn().mockResolvedValue(undefined),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);

function createMockRow(values: Record<string, string | number | Date | null>): RowDataPacket {
  return {
    constructor: { name: 'RowDataPacket' },
    ...values,
  };
}

describe('M08 communication route contract', () => {
  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('reads an existing disaster chat room without inserting a room', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createMockRow({ DI_ID: 1 })])
      .mockResolvedValueOnce([
        createMockRow({
          DCI_ID: 9,
          DI_ID: 1,
          StartedAt: new Date('2026-01-01T10:00:00.000Z'),
          EndedAt: null,
        }),
      ]);

    const response = await request(app).get('/api/m08/disasters/1/chat');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      dciId: 9,
      diId: 1,
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: null,
    });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(2);
    expect(mockExecuteDatabaseQuery.mock.calls.every(([sql]) => !sql.startsWith('INSERT'))).toBe(
      true,
    );
  });

  it('returns 404 and does not create a room when one has not been started', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createMockRow({ DI_ID: 1 })])
      .mockResolvedValueOnce([]);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app).get('/api/m08/disasters/1/chat');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Chat room was not found for this disaster.' });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(2);
    expect(mockExecuteDatabaseQuery.mock.calls.every(([sql]) => !sql.startsWith('INSERT'))).toBe(
      true,
    );
  });

  it('returns 404 when the requested disaster does not exist', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app).get('/api/m08/disasters/999/chat');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Referenced communication resource was not found.' });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
  });

  it.each(communicationEndpoints)(
    '%s %s is mounted and explicitly pending',
    async (method, path) => {
      const response =
        method === 'GET'
          ? await request(app).get(path)
          : method === 'POST'
            ? await request(app).post(path)
            : await request(app).delete(path);

      expect(response.status).toBe(501);
      expect(response.body).toEqual({ error: 'Communication endpoint not implemented' });
    },
  );

  it('keeps unknown M08 paths on the standard not-found response', async () => {
    const response = await request(app).get('/api/m08/not-a-route');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Route not found' });
  });
});
