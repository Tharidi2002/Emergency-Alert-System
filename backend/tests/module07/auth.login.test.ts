import request from 'supertest';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { app } from '../../src/app';
import * as authService from '../../src/modules/module07/auth/auth.service';
import { AuthenticationError } from '../../src/modules/module07/auth/auth.errors';

jest.mock('../../src/modules/module07/auth/auth.service', () => ({
  registerCivilian: jest.fn(),
  login: jest.fn(),
}));

jest.mock('../../src/modules/module07/audit/audit.service', () => ({
  recordAuditEvent: jest.fn(async () => undefined),
}));

const mockedLogin = jest.mocked(authService.login);

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns an access token with the user role and authority scope', async () => {
    mockedLogin.mockResolvedValue({
      accessToken: 'signed-token',
      user: {
        userId: 12,
        username: 'officer1',
        role: 'Government_Officer',
        authorityTypeId: 7,
      },
      mustResetPassword: false,
    });

    const response = await request(app).post('/api/auth/login').send({
      username: 'officer1',
      password: 'password',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      accessToken: 'signed-token',
      mustResetPassword: false,
      user: {
        userId: 12,
        username: 'officer1',
        role: 'Government_Officer',
        authorityTypeId: 7,
      },
    });
    expect(mockedLogin).toHaveBeenCalledWith({ username: 'officer1', password: 'password' });
  });

  it('rejects missing credentials before calling the login service', async () => {
    const response = await request(app).post('/api/auth/login').send({ username: 'officer1' });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Username and password are required.');
    expect(mockedLogin).not.toHaveBeenCalled();
  });

  it('returns 401 for invalid credentials', async () => {
    mockedLogin.mockRejectedValue(new AuthenticationError());

    const response = await request(app).post('/api/auth/login').send({
      username: 'officer1',
      password: 'wrong-password',
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      success: false,
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid username or password.',
    });
  });
});
