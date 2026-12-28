import request from 'supertest';
import { app } from '../src/app';
import { closeDatabase } from '../src/config/db';

const communicationEndpoints = [
  ['GET', '/api/m08/disasters/1/chat'],
  ['POST', '/api/m08/disasters/1/chat/messages'],
  ['GET', '/api/m08/disasters/1/chat/messages'],
  ['POST', '/api/m08/announcements'],
  ['GET', '/api/m08/announcements'],
  ['POST', '/api/m08/announcements/1/read'],
  ['GET', '/api/m08/notifications'],
  ['POST', '/api/m08/devices'],
  ['DELETE', '/api/m08/devices/1'],
] as const;

describe('M08 communication route contract', () => {
  afterAll(async () => {
    await closeDatabase();
  });

  it.each(communicationEndpoints)('%s %s is mounted and explicitly pending', async (method, path) => {
    const response =
      method === 'GET'
        ? await request(app).get(path)
        : method === 'POST'
          ? await request(app).post(path)
          : await request(app).delete(path);

    expect(response.status).toBe(501);
    expect(response.body).toEqual({ error: 'Communication endpoint not implemented' });
  });

  it('keeps unknown M08 paths on the standard not-found response', async () => {
    const response = await request(app).get('/api/m08/not-a-route');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Route not found' });
  });
});
