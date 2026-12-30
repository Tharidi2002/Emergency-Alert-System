// Tests who may use Module 1 and 2 (BR-02, NFR-SEC-01, NFR-SEC-02). Nothing real is touched.

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import { app } from '../src/app';
import { createFileLink } from '../src/modules/incidents/fileLink';
import { createAccessToken } from '../src/modules/module07/auth/auth.token';
import type { UserRole } from '../src/modules/module07/auth/auth.types';

const mockQuery = jest.fn<(sql: string) => Promise<unknown>>();
const mockAudit = jest.fn<(event: { actionCode: string; actorUserId: number }) => Promise<void>>();
let mockRole: UserRole = 'Civilian'; // Who is logged in. Each test can change it.

jest.mock('../src/config/db', () => ({
  pool: { query: (sql: string): Promise<unknown> => mockQuery(sql) },
}));
jest.mock('../src/modules/module07/auth/auth.repository', () => ({
  findActiveUserById: async (id: number): Promise<unknown> => ({
    U_ID: id,
    Username: 'tester',
    UserType: mockRole,
    AuthorityTypeID: null,
  }),
}));
jest.mock('../src/modules/module07/audit/audit.service', () => ({
  recordAuditEvent: (event: { actionCode: string; actorUserId: number }): Promise<void> =>
    mockAudit(event),
}));

// The login details of user number 7.
function login(role: UserRole): string {
  mockRole = role;
  const user = { userId: 7, username: 'tester', role, authorityTypeId: null };
  return `Bearer ${createAccessToken(user)}`;
}

const ADMIN_PAGES = [
  '/api/incidents/new',
  '/api/incidents/notifications',
  '/api/incidents/5/attachments',
  '/api/incidents/disasters',
  '/api/incidents/disaster-records',
  '/api/incidents/disaster-records/3',
  '/api/alerts/disasters/3/civilians',
  '/api/alerts/disasters/3/deliveries',
];

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined); // Keeps the output clean
  mockAudit.mockResolvedValue(undefined);
  mockQuery.mockResolvedValue([[], []]);
});

describe('Admin pages', () => {
  it.each(ADMIN_PAGES)('%s needs a login', async (page) => {
    const response = await request(app).get(page);

    expect(response.status).toBe(401);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it.each(ADMIN_PAGES)('%s refuses a civilian', async (page) => {
    const response = await request(app).get(page).set('Authorization', login('Civilian'));

    expect(response.status).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it.each<UserRole>(['Civilian', 'Government_Officer', 'Emergency_Team'])(
    '%s cannot verify or reject a report',
    async (role) => {
      for (const action of ['verify', 'reject']) {
        const response = await request(app)
          .post(`/api/incidents/5/${action}`)
          .set('Authorization', login(role))
          .send({ kind: 'existing', disasterId: 3, reason: 'Not real' });
        expect(response.status).toBe(403);
      }
      expect(mockQuery).not.toHaveBeenCalled();
    },
  );

  it('lets an administrator in', async () => {
    const response = await request(app)
      .get('/api/incidents/new')
      .set('Authorization', login('Administrator'));

    expect(response.status).toBe(200);
  });
});

describe('Audit log', () => {
  it('records which admin edited a disaster', async () => {
    mockQuery.mockImplementation(async (sql) =>
      sql.includes('UPDATE disasters') ? [{ affectedRows: 1 }] : [[{ id: 3 }]],
    );
    const response = await request(app)
      .put('/api/incidents/disaster-records/3')
      .set('Authorization', login('Administrator'))
      .send({
        name: 'Flood',
        description: 'Rising water',
        latitude: 6.9,
        longitude: 79.8,
        disasterTypeId: 1,
        severityLevelId: 2,
      });

    expect(response.status).toBe(200);
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ actionCode: 'disaster.update', actorUserId: 7, targetId: '3' }),
    );
  });
});

describe('Links to photos and videos', () => {
  it('refuses a link without a signature', async () => {
    const response = await request(app).get('/api/incidents/attachments/4');

    expect(response.status).toBe(403);
  });

  it('refuses a link that was changed to open another file', async () => {
    const link = createFileLink(4).replace('/attachments/4', '/attachments/5');
    const response = await request(app).get(`/api${link}`);

    expect(response.status).toBe(403);
  });

  it('refuses an old link', async () => {
    const link = createFileLink(4);
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * 60 * 60 * 1000); // 2 hours later
    const response = await request(app).get(`/api${link}`);
    jest.restoreAllMocks();

    expect(response.status).toBe(403);
  });

  it('accepts a correct link', async () => {
    const response = await request(app).get(`/api${createFileLink(4)}`);

    expect(response.status).toBe(404); // It got past the check. The fake database has no files.
  });
});
