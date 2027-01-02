import { createAccessToken } from '../../src/modules/module07/auth/auth.token';
import type { LoginUserRow } from '../../src/modules/module07/auth/auth.repository';
import type { UserRole } from '../../src/modules/module07/auth/auth.types';

export function createTestAccessToken(
  userId: number,
  role: UserRole = 'Administrator',
): string {
  return createAccessToken({
    userId,
    username: `test-user-${userId}`,
    role,
    authorityTypeId: null,
  });
}

export function createActiveTestUser(
  userId: number,
  role: UserRole = 'Administrator',
): LoginUserRow {
  return {
    constructor: { name: 'RowDataPacket' },
    U_ID: userId,
    Username: `test-user-${userId}`,
    PasswordHash: 'test-password-hash',
    UserType: role,
    AuthorityTypeID: null,
    IsUpdated: 1,
  } as LoginUserRow;
}

export function withTestBearerToken(
  userId = 7,
  role: UserRole = 'Administrator',
): { Authorization: string } {
  return {
    Authorization: `Bearer ${createTestAccessToken(userId, role)}`,
  };
}
