// Tests the disaster records API (US-DR-005). It uses a fake database, so the real one is safe.

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import { app } from '../src/app';

const mockQuery = jest.fn<(sql: string, values?: unknown[]) => Promise<unknown>>();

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

jest.mock('../src/config/db', () => ({
  pool: { query: (sql: string, values?: unknown[]): Promise<unknown> => mockQuery(sql, values) },
}));

const disaster = { id: 3, name: 'Colombo Flood', reportCount: 1 };
const report = { id: 5, name: 'Water in houses' };
const changes = {
  name: 'Colombo Flood 2',
  description: 'The water is rising.',
  latitude: 6.9271,
  longitude: 79.8612,
  disasterTypeId: 1,
  severityLevelId: 2,
};

// What the fake database answers. Each test can change these.
let disasterExists = true;
let severityMatchesType = true;

function findUpdate(): unknown[] | undefined {
  return mockQuery.mock.calls.find(([sql]) => sql.includes('UPDATE disasters'));
}

beforeEach(() => {
  disasterExists = true;
  severityMatchesType = true;
  jest.spyOn(console, 'error').mockImplementation(() => undefined); // Keeps the output clean

  mockQuery.mockImplementation(async (sql) => {
    if (sql.includes('UPDATE disasters')) return [{ affectedRows: severityMatchesType ? 1 : 0 }];
    if (sql.includes('JOIN incidents')) return [[report]];
    return [disasterExists ? [disaster] : []];
  });
});

describe('See the disasters', () => {
  it('lists all the disasters', async () => {
    const response = await request(app).get('/api/incidents/disaster-records');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([disaster]);
  });

  it('shows one disaster with its reports', async () => {
    const response = await request(app).get('/api/incidents/disaster-records/3');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...disaster, reports: [report] });
  });

  it('says when a disaster does not exist', async () => {
    disasterExists = false;
    const response = await request(app).get('/api/incidents/disaster-records/99');

    expect(response.status).toBe(404);
  });
});

describe('Edit a disaster', () => {
  it('saves the changes', async () => {
    const response = await request(app).put('/api/incidents/disaster-records/3').send(changes);

    expect(response.status).toBe(200);
    // The order is: severity, name, description, longitude, latitude, disaster, type.
    expect(findUpdate()?.[1]).toEqual([
      2,
      'Colombo Flood 2',
      'The water is rising.',
      79.8612,
      6.9271,
      3,
      1,
    ]);
  });

  it('shows what is missing and saves nothing', async () => {
    const response = await request(app).put('/api/incidents/disaster-records/3').send({});

    expect(response.status).toBe(400);
    expect(response.body.details).toContain('Name is required.');
    expect(findUpdate()).toBeUndefined();
  });

  it('refuses a severity that belongs to another type', async () => {
    severityMatchesType = false;
    const response = await request(app).put('/api/incidents/disaster-records/3').send(changes);

    expect(response.status).toBe(400);
  });

  it('does not edit a disaster that does not exist', async () => {
    disasterExists = false;
    const response = await request(app).put('/api/incidents/disaster-records/99').send(changes);

    expect(response.status).toBe(404);
    expect(findUpdate()).toBeUndefined();
  });
});

describe('Move a report to another disaster', () => {
  // Answers for the move. "moved" is how many rows the database changed.
  function answerWith(moved: number): void {
    mockQuery.mockImplementation(async (sql) => {
      if (sql.includes('UPDATE disaster_incidents')) return [{ affectedRows: moved }];
      if (sql.includes('JOIN incidents')) return [[]];
      return [disasterExists ? [disaster] : []];
    });
  }

  function findMove(): unknown[] | undefined {
    return mockQuery.mock.calls.find(([sql]) => sql.includes('UPDATE disaster_incidents'));
  }

  it('moves the report', async () => {
    answerWith(1);
    const response = await request(app).put('/api/incidents/5/disaster').send({ disasterId: 3 });

    expect(response.status).toBe(200);
    // The order is: new disaster, admin, report, new disaster.
    expect(findMove()?.[1]).toEqual([3, 2, 5, 3]);
  });

  it('refuses a report that is not verified, or is already there', async () => {
    answerWith(0);
    const response = await request(app).put('/api/incidents/5/disaster').send({ disasterId: 3 });

    expect(response.status).toBe(409);
  });

  it('does not move a report to a disaster that does not exist', async () => {
    disasterExists = false;
    answerWith(1);
    const response = await request(app).put('/api/incidents/5/disaster').send({ disasterId: 99 });

    expect(response.status).toBe(404);
    expect(findMove()).toBeUndefined();
  });

  it('asks for a disaster if none is chosen', async () => {
    const response = await request(app).put('/api/incidents/5/disaster').send({});

    expect(response.status).toBe(400);
  });
});
