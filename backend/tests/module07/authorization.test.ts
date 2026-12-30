import request from 'supertest';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { app } from '../../src/app';
import { createAccessToken } from '../../src/modules/module07/auth/auth.token';
import type { AuthenticatedUser } from '../../src/modules/module07/auth/auth.types';
import * as permissionRepository from '../../src/modules/module07/auth/permission.repository';
import * as authRepository from '../../src/modules/module07/auth/auth.repository';
import * as auditRepository from '../../src/modules/module07/audit/audit.repository';
import * as operationsRepository from '../../src/modules/module07/operations/operations.repository';

jest.mock('../../src/modules/module07/auth/permission.repository', () => ({
  hasRolePermission: jest.fn(),
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  findActiveUserById: jest.fn(),
}));

jest.mock('../../src/modules/module07/audit/audit.service', () => ({
  recordAuditEvent: jest.fn(async () => undefined),
}));

jest.mock('../../src/modules/module07/audit/audit.repository', () => ({
  insertAuditLog: jest.fn(),
  findAuditLogs: jest.fn(),
}));

jest.mock('../../src/modules/module07/operations/operations.repository', () => ({
  findAuthorityTeamAssignments: jest.fn(),
  findResponderAssignments: jest.fn(),
}));

const mockedFindAuthorityTeamAssignments = jest.mocked(
  operationsRepository.findAuthorityTeamAssignments,
);
const mockedFindResponderAssignments = jest.mocked(operationsRepository.findResponderAssignments);
const mockedHasRolePermission = jest.mocked(permissionRepository.hasRolePermission);
const mockedFindActiveUserById = jest.mocked(authRepository.findActiveUserById);
const mockedFindAuditLogs = jest.mocked(auditRepository.findAuditLogs);

const assignments = [
  {
    assignmentId: 10,
    incidentAllocationId: 20,
    responderId: 30,
    responderUsername: 'responder1',
    statusId: 1,
  },
];

function authorizationHeader(user: AuthenticatedUser): string {
  return `Bearer ${createAccessToken(user)}`;
}

function user(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    userId: 1,
    username: 'test-user',
    role: 'Civilian',
    authorityTypeId: null,
    ...overrides,
  };
}

describe('permission-based access control', () => {
  beforeEach(() => {
    mockedFindActiveUserById.mockImplementation(async (userId) => ({
      U_ID: userId,
      Username: 'test-user',
      PasswordHash: 'hash',
      UserType:
        userId === 2
          ? 'Government_Officer'
          : userId === 3
            ? 'Emergency_Team'
            : userId === 4
              ? 'Administrator'
              : 'Civilian',
      AuthorityTypeID: userId === 2 || userId === 3 ? 7 : null,
      IsUpdated: 1,
    }) as never);
    mockedHasRolePermission.mockResolvedValue(true);
    mockedFindAuditLogs.mockResolvedValue([]);
    mockedFindAuthorityTeamAssignments.mockResolvedValue(assignments);
    mockedFindResponderAssignments.mockResolvedValue(assignments);
  });

  it('rejects a request without a bearer token', async () => {
    const response = await request(app).get('/api/operations/authority/team-assignments');

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('AUTHENTICATION_REQUIRED');
    expect(mockedHasRolePermission).not.toHaveBeenCalled();
    expect(mockedFindAuthorityTeamAssignments).not.toHaveBeenCalled();
  });

  it('rejects a civilian when their role lacks the authority permission', async () => {
    mockedHasRolePermission.mockResolvedValue(false);

    const response = await request(app)
      .get('/api/operations/authority/team-assignments')
      .set('Authorization', authorizationHeader(user()));

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
    expect(mockedHasRolePermission).toHaveBeenCalledWith('Civilian', 'authority.teams.read');
    expect(mockedFindAuthorityTeamAssignments).not.toHaveBeenCalled();
  });

  it('scopes government-officer team access to the officer authority', async () => {
    const response = await request(app)
      .get('/api/operations/authority/team-assignments')
      .set(
        'Authorization',
        authorizationHeader(
          user({ userId: 2, role: 'Government_Officer', authorityTypeId: 7 }),
        ),
      );

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(assignments);
    expect(mockedHasRolePermission).toHaveBeenCalledWith(
      'Government_Officer',
      'authority.teams.read',
    );
    expect(mockedFindAuthorityTeamAssignments).toHaveBeenCalledWith(7);
  });

  it('rejects a government officer with no authority scope', async () => {
    mockedFindActiveUserById.mockResolvedValue({
      U_ID: 2,
      Username: 'officer',
      PasswordHash: 'hash',
      UserType: 'Government_Officer',
      AuthorityTypeID: null,
      IsUpdated: 1,
    } as never);

    const response = await request(app)
      .get('/api/operations/authority/team-assignments')
      .set(
        'Authorization',
        authorizationHeader(user({ userId: 2, role: 'Government_Officer', authorityTypeId: null })),
      );

    expect(response.status).toBe(403);
    expect(mockedFindAuthorityTeamAssignments).not.toHaveBeenCalled();
  });

  it('allows an emergency responder to access only responder assignments', async () => {
    const response = await request(app)
      .get('/api/operations/responder/assignments')
      .set(
        'Authorization',
        authorizationHeader(user({ userId: 3, role: 'Emergency_Team' })),
      );

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(assignments);
    expect(mockedHasRolePermission).toHaveBeenCalledWith(
      'Emergency_Team',
      'team.assignments.read_own',
    );
    expect(mockedFindResponderAssignments).toHaveBeenCalledWith(3);
  });

  it('rejects an emergency responder from authority team management', async () => {
    mockedHasRolePermission.mockResolvedValue(false);

    const response = await request(app)
      .get('/api/operations/authority/team-assignments')
      .set(
        'Authorization',
        authorizationHeader(user({ userId: 3, role: 'Emergency_Team', authorityTypeId: 7 })),
      );

    expect(response.status).toBe(403);
    expect(mockedHasRolePermission).toHaveBeenCalledWith(
      'Emergency_Team',
      'authority.teams.read',
    );
    expect(mockedFindAuthorityTeamAssignments).not.toHaveBeenCalled();
  });

  it('rejects an invalid access token', async () => {
    const response = await request(app)
      .get('/api/operations/responder/assignments')
      .set('Authorization', 'Bearer invalid-token');

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('INVALID_TOKEN');
    expect(mockedHasRolePermission).not.toHaveBeenCalled();
    expect(mockedFindResponderAssignments).not.toHaveBeenCalled();
  });

  it('does not expose an audit-log write endpoint to ordinary users', async () => {
    const response = await request(app)
      .post('/api/audit/logs')
      .set('Authorization', authorizationHeader(user()));

    expect(response.status).toBe(404);
  });

  it('allows an administrator to investigate audit records', async () => {
    const response = await request(app)
      .get('/api/audit/logs?limit=25&offset=0')
      .set('Authorization', authorizationHeader(user({ userId: 4, role: 'Administrator' })));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: [],
      pagination: { limit: 25, offset: 0, count: 0 },
    });
    expect(mockedFindAuditLogs).toHaveBeenCalledWith(25, 0);
  });

  it('rejects an ordinary user from audit-log administration', async () => {
    mockedHasRolePermission.mockResolvedValue(false);

    const response = await request(app)
      .get('/api/audit/logs')
      .set('Authorization', authorizationHeader(user()));

    expect(response.status).toBe(403);
    expect(mockedFindAuditLogs).not.toHaveBeenCalled();
  });
});
