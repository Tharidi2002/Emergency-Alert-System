import type { PoolConnection } from 'mysql2/promise';
import { describe, expect, it, jest } from '@jest/globals';

import { pool } from '../../src/config/db';
import { deactivateAccount } from '../../src/modules/module07/account/account.repository';

jest.mock('../../src/config/db', () => ({
  pool: {
    getConnection: jest.fn(),
  },
}));

const mockedGetConnection = jest.mocked(pool.getConnection);

function createConnection(): PoolConnection {
  const execute = jest.fn() as jest.Mock;
  const resolveOnce = execute.mockResolvedValueOnce as unknown as (value: unknown) => void;
  resolveOnce([{ affectedRows: 1 }]);
  resolveOnce([{ affectedRows: 1 }]);

  return {
    beginTransaction: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
    execute,
  } as unknown as PoolConnection;
}

describe('account deletion repository', () => {
  it('deactivates the account and anonymizes profile identifiers in one transaction', async () => {
    const connection = createConnection();
    mockedGetConnection.mockResolvedValue(connection);
    const execute = connection.execute as jest.Mock;

    await expect(deactivateAccount(42)).resolves.toBe(true);

    expect(connection.beginTransaction).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('IsDeleted = 1'),
      [42],
    );
    expect(execute).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("Username = CONCAT('deleted_', U_ID)"),
      [42],
    );
    expect(execute).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("F_Name = 'Deleted'"),
      [42],
    );
    expect(connection.commit).toHaveBeenCalledTimes(1);
    expect(connection.release).toHaveBeenCalledTimes(1);
  });

  it('does not anonymize profile data when there is no active account', async () => {
    const connection = {
      beginTransaction: jest.fn(),
      commit: jest.fn(),
      rollback: jest.fn(),
      release: jest.fn(),
      execute: jest.fn() as jest.Mock,
    } as unknown as PoolConnection;
    const resolve = (connection.execute as jest.Mock).mockResolvedValue as unknown as (
      value: unknown,
    ) => void;
    resolve([{ affectedRows: 0 }]);
    mockedGetConnection.mockResolvedValue(connection);

    await expect(deactivateAccount(42)).resolves.toBe(false);

    expect(connection.execute as jest.Mock).toHaveBeenCalledTimes(1);
    expect(connection.rollback).toHaveBeenCalledTimes(1);
    expect(connection.commit).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalledTimes(1);
  });
});
