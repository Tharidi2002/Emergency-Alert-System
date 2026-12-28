import request from 'supertest';
import { app } from '../src/app';
import { closeDatabase, pingDatabase } from '../src/config/db';

// Keep these API tests independent of the shared MySQL database and safe to run in CI.
jest.mock('../src/config/db', () => ({
  closeDatabase: jest.fn().mockResolvedValue(undefined),
  pingDatabase: jest.fn(),
}));

const mockPingDatabase = jest.mocked(pingDatabase);

describe('GET /api/health', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('reports the API and database as healthy when the read-only check succeeds', async () => {
    mockPingDatabase.mockResolvedValue(undefined);

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', api: 'ok', database: 'ok' });
    expect(mockPingDatabase).toHaveBeenCalledTimes(1);
  });

  it('reports a degraded API when the database check fails', async () => {
    mockPingDatabase.mockRejectedValue(new Error('Database unavailable'));

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'degraded',
      api: 'ok',
      database: 'unavailable',
    });
  });
});
