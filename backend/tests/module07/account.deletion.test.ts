import request from 'supertest';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { app } from '../../src/app';
import { createAccessToken, createDeletionConfirmationToken, verifyDeletionConfirmationToken } from '../../src/modules/module07/auth/auth.token';
import type { AuthenticatedUser } from '../../src/modules/module07/auth/auth.types';
import * as auditService from '../../src/modules/module07/audit/audit.service';
import * as authRepository from '../../src/modules/module07/auth/auth.repository';
import * as accountRepository from '../../src/modules/module07/account/account.repository';

jest.mock('../../src/modules/module07/audit/audit.service', () => ({
  recordAuditEvent: jest.fn(async () => undefined),
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  findActiveUserById: jest.fn(),
}));

jest.mock('../../src/modules/module07/account/account.repository', () => ({
  deactivateAccount: jest.fn(),
}));

const mockedRecordAuditEvent = jest.mocked(auditService.recordAuditEvent);
const mockedDeactivateAccount = jest.mocked(accountRepository.deactivateAccount);
const mockedFindActiveUserById = jest.mocked(authRepository.findActiveUserById);

function authorizationHeader(userId = 42, role: AuthenticatedUser['role'] = 'Civilian'): string {
  return `Bearer ${createAccessToken({
    userId,
    username: 'civilian42',
    role,
    authorityTypeId: null,
  })}`;
}

describe('civilian account deletion', () => {
  beforeEach(() => {
    mockedFindActiveUserById.mockImplementation(async (userId) => ({
      U_ID: userId,
      Username: 'civilian42',
      PasswordHash: 'hash',
      UserType: userId === 1 ? 'Government_Officer' : 'Civilian',
      AuthorityTypeID: userId === 1 ? 7 : null,
      IsUpdated: 1,
    }) as never);
    mockedDeactivateAccount.mockResolvedValue(true);
  });

  it('initiates deletion and returns a short-lived confirmation token', async () => {
    const response = await request(app)
      .post('/api/account/deletion-request')
      .set('Authorization', authorizationHeader());

    expect(response.status).toBe(202);
    expect(response.body.success).toBe(true);
    expect(response.body.expiresInSeconds).toBe(900);
    expect(verifyDeletionConfirmationToken(response.body.confirmationToken)).toBe(42);
    expect(mockedRecordAuditEvent).toHaveBeenCalled();
  });

  it('confirms deletion and deactivates the authenticated account', async () => {
    const confirmationToken = createDeletionConfirmationToken(42);

    const response = await request(app)
      .post('/api/account/deletion-confirm')
      .set('Authorization', authorizationHeader())
      .send({ confirmationToken });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(mockedDeactivateAccount).toHaveBeenCalledWith(42);
    expect(mockedRecordAuditEvent).toHaveBeenCalled();
  });

  it('rejects an invalid confirmation token without deactivating the account', async () => {
    const response = await request(app)
      .post('/api/account/deletion-confirm')
      .set('Authorization', authorizationHeader())
      .send({ confirmationToken: 'invalid-token' });

    expect(response.status).toBe(400);
    expect(mockedDeactivateAccount).not.toHaveBeenCalled();
  });

  it('rejects a confirmation token belonging to another account', async () => {
    const response = await request(app)
      .post('/api/account/deletion-confirm')
      .set('Authorization', authorizationHeader(42))
      .send({ confirmationToken: createDeletionConfirmationToken(99) });

    expect(response.status).toBe(403);
    expect(mockedDeactivateAccount).not.toHaveBeenCalled();
  });

  it('allows only civilians to request deletion', async () => {
    const response = await request(app)
      .post('/api/account/deletion-request')
      .set('Authorization', authorizationHeader(1, 'Government_Officer'));

    expect(response.status).toBe(403);
    expect(mockedRecordAuditEvent).not.toHaveBeenCalled();
  });
});
