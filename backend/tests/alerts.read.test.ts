// Tests that a read alert is saved, and does not come back. The databases are fake.

import { beforeEach, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import { app } from '../src/app';
import { createAccessToken } from '../src/modules/module07/auth/auth.token';

let mockSaved: unknown[][] = []; // The rows that were added to the audit log
let mockAuditWorks = true;

jest.mock('../src/config/db', () => ({
  pool: { query: async (): Promise<unknown> => [[{ id: 4, disasterId: 2, message: 'Flood.' }]] },
}));
jest.mock('../src/modules/module07/config/audit-db', () => ({
  auditPool: {
    query: async (sql: string, values: unknown[][][]): Promise<unknown> => {
      if (!mockAuditWorks) throw new Error('No connection');
      if (sql.startsWith('INSERT')) mockSaved.push(...values[0]);
      return [mockSaved.map((row) => ({ id: row[3] }))];
    },
  },
}));
jest.mock('../src/modules/emergency-alerts/civilian.service', () => ({
  AlertError: class extends Error {},
  getAlertRadius: async (): Promise<number> => 5000,
  findNearbyCivilians: async (): Promise<number[]> => [7], // Only person 7 is near
}));
jest.mock('../src/modules/module07/auth/auth.repository', () => ({
  findActiveUserById: async (id: number): Promise<unknown> => ({
    U_ID: id,
    Username: 'jane',
    UserType: 'Civilian',
    AuthorityTypeID: null,
  }),
}));

function login(userId: number): string {
  const user = { userId, username: 'jane', role: 'Civilian' as const, authorityTypeId: null };
  return `Bearer ${createAccessToken(user)}`;
}

async function getAlertIds(userId: number): Promise<number[]> {
  const response = await request(app).get('/api/alerts/mine').set('Authorization', login(userId));
  return response.body.map(({ id }: { id: number }) => id);
}

function read(userId: number, ids: unknown): request.Test {
  return request(app).post('/api/alerts/read').set('Authorization', login(userId)).send({ ids });
}

beforeEach(() => {
  mockSaved = [];
  mockAuditWorks = true;
  jest.spyOn(console, 'error').mockImplementation(() => undefined); // Keeps the output clean
});

it('does not send an alert again after it was read', async () => {
  expect(await getAlertIds(7)).toEqual([4]);
  expect((await read(7, [4])).status).toBe(204);
  expect(await getAlertIds(7)).toEqual([]);
});

it('saves only one row when OK is sent twice', async () => {
  await read(7, [4]);
  await read(7, [4]);
  expect(mockSaved).toHaveLength(1);
});

it('does not save an alert that was not for this person', async () => {
  await read(8, [4]);
  expect(mockSaved).toHaveLength(0);
});

it('refuses a request without a list, or without a login', async () => {
  expect((await read(7, 'all')).status).toBe(400);
  expect(
    (
      await request(app)
        .post('/api/alerts/read')
        .send({ ids: [4] })
    ).status,
  ).toBe(401);
});

it('still shows the alert when the audit log is not working', async () => {
  mockAuditWorks = false;
  expect(await getAlertIds(7)).toEqual([4]);
});
