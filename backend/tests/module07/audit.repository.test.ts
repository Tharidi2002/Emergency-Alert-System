import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { auditPool } from '../../src/modules/module07/config/audit-db';
import { insertAuditLog } from '../../src/modules/module07/audit/audit.repository';

jest.mock('../../src/modules/module07/config/audit-db', () => ({
  auditPool: {
    execute: jest.fn(),
  },
}));

const mockedExecute = jest.mocked(auditPool.execute);

describe('audit repository', () => {
  beforeEach(() => {
    mockedExecute.mockResolvedValue([{ affectedRows: 1 }, []] as never);
  });

  it('writes audit records through the separate audit database pool', async () => {
    await insertAuditLog({
      actorUserId: 12,
      actorUsername: 'admin',
      actorRole: 'Administrator',
      actionCode: 'users.manage',
      targetType: 'user',
      targetId: '42',
      description: 'Updated user status.',
      ipAddress: '127.0.0.1',
      userAgent: 'test-agent',
      requestId: 'request-123',
      metadata: { enabled: false },
      isSuccessful: true,
    });

    expect(mockedExecute).toHaveBeenCalledTimes(1);
    const parameters = mockedExecute.mock.calls[0]?.[1] as unknown[];
    expect(parameters).toEqual([
      12,
      'admin',
      'Administrator',
      'users.manage',
      'user',
      '42',
      'Updated user status.',
      '127.0.0.1',
      'test-agent',
      'request-123',
      '{"enabled":false}',
      1,
    ]);
  });

  it('stores failed actions with IsSuccessful set to zero', async () => {
    await insertAuditLog({
      actionCode: 'auth.login',
      actorUsername: 'unknown-user',
      isSuccessful: false,
    });

    const parameters = mockedExecute.mock.calls[0]?.[1] as unknown[];
    expect(parameters?.[3]).toBe('auth.login');
    expect(parameters?.[11]).toBe(0);
  });
});
