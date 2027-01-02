import request from 'supertest';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { app } from '../../src/app';
import { closeDatabase, executeDatabaseQuery } from '../../src/config/db';
import { env } from '../../src/config/env';
import { findActiveUserById } from '../../src/modules/module07/auth/auth.repository';
import { createActiveTestUser, withTestBearerToken } from '../helpers/authentication';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  closeDatabase: jest.fn().mockResolvedValue(undefined),
  executeDatabaseQuery: jest.fn(),
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  ...jest.requireActual('../../src/modules/module07/auth/auth.repository'),
  findActiveUserById: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);
const mockFindActiveUserById = jest.mocked(findActiveUserById);

function createMockRow(values: Record<string, string | number | Date | null>): RowDataPacket {
  return {
    constructor: { name: 'RowDataPacket' },
    ...values,
  };
}

function createInsertResult(insertId: number): ResultSetHeader {
  return {
    constructor: { name: 'ResultSetHeader' },
    affectedRows: 1,
    changedRows: 0,
    fieldCount: 0,
    info: '',
    insertId,
    serverStatus: 0,
    warningStatus: 0,
  };
}

describe('M08 communication route contract', () => {
  const originalNodeEnv = env.NODE_ENV;

  beforeEach(() => {
    env.NODE_ENV = 'development';
    mockFindActiveUserById.mockResolvedValue(createActiveTestUser(7));
  });

  afterEach(() => {
    env.NODE_ENV = originalNodeEnv;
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

    const response = await request(app)
      .get('/api/m08/disasters/1/chat')
      .set(withTestBearerToken());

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

    const response = await request(app)
      .get('/api/m08/disasters/1/chat')
      .set(withTestBearerToken());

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

    const response = await request(app)
      .get('/api/m08/disasters/999/chat')
      .set(withTestBearerToken());

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Referenced communication resource was not found.' });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
  });

  it('registers a device without returning its token', async () => {
    const token = 'stage-11-test-device-token';
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createMockRow({ U_ID: 7 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(createInsertResult(21))
      .mockResolvedValueOnce([
        createMockRow({
          UD_ID: 21,
          U_ID: 7,
          DeviceToken: token,
          Platform: 'Web',
          IsActive: 1,
          CreatedAt: new Date('2026-01-01T10:00:00.000Z'),
          LastSeenAt: new Date('2026-01-01T10:00:00.000Z'),
        }),
      ]);

    const response = await request(app)
      .post('/api/m08/devices')
      .set(withTestBearerToken())
      .send({ deviceToken: token, platform: 'Web' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      udId: 21,
      uId: 7,
      platform: 'Web',
      isActive: true,
      createdAt: '2026-01-01T10:00:00.000Z',
      lastSeenAt: '2026-01-01T10:00:00.000Z',
    });
    expect(JSON.stringify(response.body)).not.toContain(token);
    expect(mockExecuteDatabaseQuery.mock.calls[2][0]).toContain(
      'INSERT INTO user_devices (U_ID, DeviceToken, Platform, IsActive, CreatedAt, LastSeenAt)',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[2][1]).toEqual([7, token, 'Web']);
  });

  it('soft-deactivates only a device owned by the current user', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createMockRow({ U_ID: 7 })])
      .mockResolvedValueOnce({
        constructor: { name: 'ResultSetHeader' },
        affectedRows: 1,
        changedRows: 1,
        fieldCount: 0,
        info: '',
        insertId: 0,
        serverStatus: 0,
        warningStatus: 0,
      });

    const response = await request(app)
      .delete('/api/m08/devices/21')
      .set(withTestBearerToken());

    expect(response.status).toBe(204);
    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toBe(
      'UPDATE user_devices SET IsActive = 0, LastSeenAt = CURRENT_TIMESTAMP WHERE UD_ID = ? AND U_ID = ?',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[1][1]).toEqual([21, 7]);
  });

  it('validates device registration input before querying the database', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await request(app)
      .post('/api/m08/devices')
      .set(withTestBearerToken())
      .send({ deviceToken: 'invalid-platform-token', platform: 'Desktop' });

    expect(response.status).toBe(400);
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });

  it('rejects a token owned by another user without logging the token', async () => {
    const token = 'stage-11-test-device-token';
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createMockRow({ U_ID: 7 })])
      .mockResolvedValueOnce([
        createMockRow({
          UD_ID: 21,
          U_ID: 8,
          DeviceToken: token,
          Platform: 'Web',
          IsActive: 1,
          CreatedAt: new Date('2026-01-01T10:00:00.000Z'),
          LastSeenAt: new Date('2026-01-01T10:00:00.000Z'),
        }),
      ]);

    const response = await request(app)
      .post('/api/m08/devices')
      .set(withTestBearerToken())
      .send({ deviceToken: token, platform: 'Web' });

    expect(response.status).toBe(409);
    expect(JSON.stringify(response.body)).not.toContain(token);
    expect(errorLog.mock.calls.flat().map(String).join(' ')).not.toContain(token);
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(2);
  });

  it('keeps unknown M08 paths on the standard not-found response', async () => {
    const response = await request(app).get('/api/m08/not-a-route');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Route not found' });
  });
});
