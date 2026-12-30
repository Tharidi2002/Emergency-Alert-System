import request from 'supertest';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { app } from '../../src/app';
import { createAccessToken } from '../../src/modules/module07/auth/auth.token';
import type { AuthenticatedUser } from '../../src/modules/module07/auth/auth.types';
import * as permissionRepository from '../../src/modules/module07/auth/permission.repository';
import * as authRepository from '../../src/modules/module07/auth/auth.repository';
import * as auditService from '../../src/modules/module07/audit/audit.service';
import * as profileRepository from '../../src/modules/module07/profile/profile.repository';
import type { PersonalProfile } from '../../src/modules/module07/profile/profile.repository';

jest.mock('../../src/modules/module07/auth/permission.repository', () => ({
  hasRolePermission: jest.fn(),
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  findActiveUserById: jest.fn(),
}));

jest.mock('../../src/modules/module07/audit/audit.service', () => ({
  recordAuditEvent: jest.fn(async () => undefined),
}));

jest.mock('../../src/modules/module07/profile/profile.repository', () => ({
  findOwnProfile: jest.fn(),
  updateOwnProfile: jest.fn(),
}));

const mockedHasRolePermission = jest.mocked(permissionRepository.hasRolePermission);
const mockedFindActiveUserById = jest.mocked(authRepository.findActiveUserById);
const mockedRecordAuditEvent = jest.mocked(auditService.recordAuditEvent);
const mockedFindOwnProfile = jest.mocked(profileRepository.findOwnProfile);
const mockedUpdateOwnProfile = jest.mocked(profileRepository.updateOwnProfile);

const profile = {
  userId: 42,
  username: 'civilian42',
  firstName: 'Jane',
  middleName: null,
  lastName: 'Doe',
  userType: 'Civilian',
  authorityTypeId: null,
} as unknown as PersonalProfile;

function authorizationHeader(userId = 42): string {
  const user: AuthenticatedUser = {
    userId,
    username: 'civilian42',
    role: 'Civilian',
    authorityTypeId: null,
  };
  return `Bearer ${createAccessToken(user)}`;
}

describe('personal profile endpoints', () => {
  beforeEach(() => {
    mockedFindActiveUserById.mockResolvedValue({
      U_ID: 42,
      Username: 'civilian42',
      PasswordHash: 'hash',
      UserType: 'Civilian',
      AuthorityTypeID: null,
      IsUpdated: 1,
    } as never);
    mockedHasRolePermission.mockResolvedValue(true);
    mockedFindOwnProfile.mockResolvedValue(profile);
    mockedUpdateOwnProfile.mockResolvedValue(true);
  });

  it('returns the authenticated civilian profile', async () => {
    const response = await request(app)
      .get('/api/profile/me')
      .set('Authorization', authorizationHeader());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: profile });
    expect(mockedFindOwnProfile).toHaveBeenCalledWith(42);
    expect(mockedRecordAuditEvent).toHaveBeenCalled();
  });

  it('updates valid personal information for the authenticated user', async () => {
    const response = await request(app)
      .patch('/api/profile/me')
      .set('Authorization', authorizationHeader())
      .send({ firstName: 'Janet', middleName: 'Marie' });

    expect(response.status).toBe(200);
    expect(mockedUpdateOwnProfile).toHaveBeenCalledWith(42, {
      firstName: 'Janet',
      middleName: 'Marie',
    });
    expect(mockedFindOwnProfile).toHaveBeenCalledWith(42);
    expect(mockedRecordAuditEvent).toHaveBeenCalled();
  });

  it('rejects invalid profile updates before writing to the database', async () => {
    const response = await request(app)
      .patch('/api/profile/me')
      .set('Authorization', authorizationHeader())
      .send({ firstName: '' });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Validation failed.');
    expect(mockedUpdateOwnProfile).not.toHaveBeenCalled();
  });

  it('requires the profile read permission', async () => {
    mockedHasRolePermission.mockResolvedValue(false);

    const response = await request(app)
      .get('/api/profile/me')
      .set('Authorization', authorizationHeader());

    expect(response.status).toBe(403);
    expect(mockedFindOwnProfile).not.toHaveBeenCalled();
  });

  it('requires authentication', async () => {
    const response = await request(app).get('/api/profile/me');

    expect(response.status).toBe(401);
    expect(mockedFindOwnProfile).not.toHaveBeenCalled();
  });
});
