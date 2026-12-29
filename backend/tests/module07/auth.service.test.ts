import type { PoolConnection } from 'mysql2/promise';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { pool } from '../../src/config/db';
import { findUserByUsername, insertUser, insertUserInfo } from '../../src/modules/module07/auth/auth.repository';
import { registerCivilian } from '../../src/modules/module07/auth/auth.service';
import { hash } from 'bcryptjs';

jest.mock('../../src/config/db', () => ({
  pool: {
    getConnection: jest.fn(),
  },
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  findUserByUsername: jest.fn(),
  insertUser: jest.fn(),
  insertUserInfo: jest.fn(),
}));

jest.mock('bcryptjs', () => ({
  hash: jest.fn(),
}));

const mockedGetConnection = jest.mocked(pool.getConnection);
const mockedFindUserByUsername = jest.mocked(findUserByUsername);
const mockedInsertUser = jest.mocked(insertUser);
const mockedInsertUserInfo = jest.mocked(insertUserInfo);
const mockedHash = jest.mocked(hash);

const registration = {
  firstName: 'John',
  middleName: 'Michael',
  lastName: 'Smith',
  username: 'johnsmith',
  password: 'StrongPassword123',
};

function createConnection(): PoolConnection {
  return {
    beginTransaction: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
  } as unknown as PoolConnection;
}

describe('registerCivilian service', () => {
  let connection: PoolConnection;

  beforeEach(() => {
    connection = createConnection();
    mockedGetConnection.mockResolvedValue(connection);
    mockedHash.mockResolvedValue('hashed-password');
    mockedFindUserByUsername.mockResolvedValue(false);
    mockedInsertUser.mockResolvedValue(42);
    mockedInsertUserInfo.mockResolvedValue(undefined);
  });

  it('creates the user and civilian profile in one committed transaction', async () => {
    await registerCivilian(registration);

    expect(mockedHash).toHaveBeenCalledWith(registration.password, 12);
    expect(connection.beginTransaction).toHaveBeenCalledTimes(1);
    expect(mockedFindUserByUsername).toHaveBeenCalledWith(connection, registration.username);
    expect(mockedInsertUser).toHaveBeenCalledWith(
      connection,
      registration.username,
      'hashed-password',
    );
    expect(mockedInsertUserInfo).toHaveBeenCalledWith(
      connection,
      42,
      registration.firstName,
      registration.middleName,
      registration.lastName,
    );
    expect(connection.commit).toHaveBeenCalledTimes(1);
    expect(connection.rollback).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalledTimes(1);
  });

  it('rejects an existing username and rolls back without inserting', async () => {
    mockedFindUserByUsername.mockResolvedValue(true);

    await expect(registerCivilian(registration)).rejects.toEqual(
      expect.objectContaining({
        statusCode: 409,
        code: 'USERNAME_EXISTS',
        message: 'This username is already taken.',
      }),
    );

    expect(mockedInsertUser).not.toHaveBeenCalled();
    expect(mockedInsertUserInfo).not.toHaveBeenCalled();
    expect(connection.commit).not.toHaveBeenCalled();
    expect(connection.rollback).toHaveBeenCalledTimes(1);
    expect(connection.release).toHaveBeenCalledTimes(1);
  });

  it('maps a concurrent database duplicate to USERNAME_EXISTS', async () => {
    mockedInsertUser.mockRejectedValue({ code: 'ER_DUP_ENTRY' });

    await expect(registerCivilian(registration)).rejects.toEqual(
      expect.objectContaining({
        statusCode: 409,
        code: 'USERNAME_EXISTS',
      }),
    );

    expect(mockedInsertUserInfo).not.toHaveBeenCalled();
    expect(connection.rollback).toHaveBeenCalledTimes(1);
    expect(connection.release).toHaveBeenCalledTimes(1);
  });
});
