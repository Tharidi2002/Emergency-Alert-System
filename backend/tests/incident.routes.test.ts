// Tests the Module 1 API. It uses a fake database, so the real one is never touched.

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import { app } from '../src/app';

const mockQuery = jest.fn<(sql: string, values?: unknown[]) => Promise<unknown>>();
const mockCommit = jest.fn<() => Promise<void>>(async () => undefined);
const mockRollback = jest.fn<() => Promise<void>>(async () => undefined);

// Pretends that admin number 2 is logged in. The real login has its own tests.
jest.mock('../src/modules/module07/middlewares/authentication', () => ({
  authenticate: (request: { auth?: unknown }, _response: unknown, next: () => void): void => {
    request.auth = { userId: 2, username: 'admin', role: 'Administrator', authorityTypeId: null };
    next();
  },
}));
jest.mock('../src/modules/module07/auth/permission.repository', () => ({
  hasRolePermission: async (): Promise<boolean> => true,
}));
jest.mock('../src/modules/module07/audit/audit.service', () => ({
  recordAuditEvent: async (): Promise<void> => undefined,
}));

jest.mock('../src/config/db', () => {
  const query = (sql: string, values?: unknown[]): Promise<unknown> => mockQuery(sql, values);
  const connection = {
    query,
    beginTransaction: async (): Promise<void> => undefined,
    commit: (): Promise<void> => mockCommit(),
    rollback: (): Promise<void> => mockRollback(),
    release: (): void => undefined,
  };
  return { pool: { query, getConnection: async (): Promise<unknown> => connection } };
});

const goodReport = {
  name: 'Flood on Main Street',
  description: 'Water is entering houses.',
  latitude: 6.9271,
  longitude: 79.8612,
  disasterTypeId: 1,
  severityLevelId: 2,
};

// What the fake database answers. Each test can change these.
let reportIsNew = true;
let disasterExists = true;
let notificationsWork = true;

// Finds a query that was sent to the fake database.
function findQuery(text: string): unknown[] | undefined {
  return mockQuery.mock.calls.find(([sql]) => sql.includes(text));
}

beforeEach(() => {
  reportIsNew = true;
  disasterExists = true;
  notificationsWork = true;
  jest.spyOn(console, 'error').mockImplementation(() => undefined); // Keeps the output clean

  mockQuery.mockImplementation(async (sql) => {
    if (sql.includes('INSERT INTO notifications') && !notificationsWork) {
      throw new Error('Notifications are not working');
    }
    if (sql.includes('INSERT INTO')) return [{ insertId: 7, affectedRows: 1 }];
    if (sql.includes('FROM severity_levels')) return [[{ SL_ID: 2 }]];
    if (sql.includes('FROM status_types')) return [[{ ST_ID: 1 }]];
    if (sql.includes('FROM disaster_incidents')) return [[]];
    if (sql.includes('FROM incidents')) return [reportIsNew ? [{ IN_ID: 5 }] : []];
    if (sql.includes('FROM disasters')) return [disasterExists ? [{ DI_ID: 3 }] : []];
    return [{ affectedRows: 1 }];
  });
});

describe('Submit a report (US-DR-001, US-DR-003)', () => {
  it('saves the report and notifies the admins', async () => {
    const response = await request(app).post('/api/incidents').send(goodReport);

    expect(response.status).toBe(201);
    expect(response.body.id).toBe(7);
    expect(findQuery('INSERT INTO incidents')).toBeDefined();
    expect(findQuery("'Administrator'")).toBeDefined();
  });

  it('shows what is missing and saves nothing', async () => {
    const response = await request(app).post('/api/incidents').send({});

    expect(response.status).toBe(400);
    expect(response.body.details).toContain('Name is required.');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('keeps the report even if the notification fails', async () => {
    notificationsWork = false;
    const response = await request(app).post('/api/incidents').send(goodReport);

    expect(response.status).toBe(201);
    expect(mockRollback).toHaveBeenCalledTimes(1); // Only the notification is undone
  });
});

describe('Verify a report (US-DR-004, US-DR-005)', () => {
  it('links the report to an existing disaster', async () => {
    const response = await request(app)
      .post('/api/incidents/5/verify')
      .send({ kind: 'existing', disasterId: 3 });

    expect(response.status).toBe(200);
    // The values are: disaster 3, report 5, admin 2.
    expect(findQuery('INSERT INTO disaster_incidents')?.[1]).toEqual([3, 5, 2]);
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('creates a new disaster from the report', async () => {
    const response = await request(app)
      .post('/api/incidents/5/verify')
      .send({ kind: 'new', disasterName: 'Colombo Flood', severityLevelId: 2 });

    expect(response.status).toBe(200);
    expect(response.body.disasterId).toBe(7);
    expect(findQuery('INSERT INTO disaster_incidents')?.[1]).toEqual([7, 5, 2]);
  });

  it('does not process the same report twice', async () => {
    reportIsNew = false;
    const response = await request(app)
      .post('/api/incidents/5/verify')
      .send({ kind: 'existing', disasterId: 3 });

    expect(response.status).toBe(409);
    expect(findQuery('INSERT INTO disaster_incidents')).toBeUndefined();
    expect(mockRollback).toHaveBeenCalledTimes(1);
  });

  it('does not link to a disaster that does not exist', async () => {
    disasterExists = false;
    const response = await request(app)
      .post('/api/incidents/5/verify')
      .send({ kind: 'existing', disasterId: 99 });

    expect(response.status).toBe(404);
    expect(findQuery('INSERT INTO disaster_incidents')).toBeUndefined();
  });

  it('asks for a disaster if none is chosen', async () => {
    const response = await request(app).post('/api/incidents/5/verify').send({});

    expect(response.status).toBe(400);
  });
});

describe('Reject a report (US-DR-004)', () => {
  it('saves the reason', async () => {
    const response = await request(app)
      .post('/api/incidents/5/reject')
      .send({ reason: 'Not a real event' });

    expect(response.status).toBe(200);
    // The values are: the reason, admin 2, report 5.
    expect(findQuery('SET IsDeleted = 1')?.[1]).toEqual(['Not a real event', 2, 5]);
  });

  it('does not reject without a reason', async () => {
    const response = await request(app).post('/api/incidents/5/reject').send({ reason: '  ' });

    expect(response.status).toBe(400);
    expect(findQuery('SET IsDeleted = 1')).toBeUndefined();
  });
});

describe('Create a disaster without a report (FR-DR-02)', () => {
  it('creates the disaster', async () => {
    const response = await request(app).post('/api/incidents/disasters').send(goodReport);

    expect(response.status).toBe(201);
    expect(findQuery('INSERT INTO disasters')).toBeDefined();
  });
});
