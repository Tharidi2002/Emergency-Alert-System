import request from 'supertest';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { app } from '../../src/app';
import * as authService from '../../src/modules/module07/auth/auth.service';
import { RegistrationError } from '../../src/modules/module07/auth/auth.errors';

jest.mock('../../src/modules/module07/auth/auth.service', () => ({
  registerCivilian: jest.fn(),
  login: jest.fn(),
}));

jest.mock('../../src/modules/module07/audit/audit.service', () => ({
  recordAuditEvent: jest.fn(async () => undefined),
}));

const mockedRegister = jest.mocked(authService.registerCivilian);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('POST /api/auth/register', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const validUser = {
    firstName: 'John',
    middleName: 'Michael',
    lastName: 'Smith',
    username: 'johnsmith',
    password: 'StrongPassword123',
  };

  it('should register a civilian successfully', async () => {
    mockedRegister.mockResolvedValue(undefined);

    const response = await request(app).post('/api/auth/register').send(validUser);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      message: 'Civilian account created successfully.',
      data: {
        username: validUser.username,
        userType: 'Civilian',
      },
    });
    expect(mockedRegister).toHaveBeenCalledTimes(1);
    expect(mockedRegister).toHaveBeenCalledWith(validUser);
  });

  it('should reject an invalid first name', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...validUser,
        firstName: '',
      });

    expect(response.status).toBe(400);
    expect(mockedRegister).not.toHaveBeenCalled();
  });

  it('should reject an invalid last name', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...validUser,
        lastName: '',
      });

    expect(response.status).toBe(400);
    expect(mockedRegister).not.toHaveBeenCalled();
  });

  it('should reject a username shorter than 3 characters', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...validUser,
        username: 'ab',
      });

    expect(response.status).toBe(400);
  });

  it('should reject a username containing spaces', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...validUser,
        username: 'john smith',
      });

    expect(response.status).toBe(400);
  });

  it('should reject a password shorter than 8 characters', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...validUser,
        password: '1234567',
      });

    expect(response.status).toBe(400);
  });

  it('should reject a password exceeding 72 UTF-8 bytes', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        ...validUser,
        password: 'a'.repeat(73),
      });

    expect(response.status).toBe(400);
  });

  it('should reject a missing password', async () => {
    const invalidUser = {
      firstName: validUser.firstName,
      middleName: validUser.middleName,
      lastName: validUser.lastName,
      username: validUser.username,
    };

    const response = await request(app).post('/api/auth/register').send(invalidUser);

    expect(response.status).toBe(400);
  });

  it('should reject an empty request body', async () => {
    const response = await request(app).post('/api/auth/register').send({});

    expect(response.status).toBe(400);
  });

  it('should handle an existing username', async () => {
    mockedRegister.mockRejectedValue(
      new RegistrationError('This username is already taken.', 409, 'USERNAME_EXISTS'),
    );

    const response = await request(app).post('/api/auth/register').send(validUser);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('USERNAME_EXISTS');
    expect(response.body.message).toBe('This username is already taken.');
  });
});
