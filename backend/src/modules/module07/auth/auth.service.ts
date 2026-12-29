import bcrypt, { compare } from 'bcryptjs';
import { pool } from '../../../config/db';
import {
  findActiveUserById,
  findUserByUsername,
  findUserForLogin,
  insertUser,
  insertUserInfo,
  updatePassword,
} from './auth.repository';
import type { CivilianRegistrationRequest, LoginRequest, PasswordResetRequest } from './auth.validation';
import { AuthenticationError, RegistrationError } from './auth.errors';
import { createAccessToken } from './auth.token';
import type { UserRole } from './auth.types';

export async function registerCivilian(data: CivilianRegistrationRequest): Promise<void> {
  // Hash the password before opening a database transaction.
  const passwordHash = await bcrypt.hash(data.password, 12);

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const usernameExists = await findUserByUsername(connection, data.username);

    if (usernameExists) {
      throw new RegistrationError('This username is already taken.', 409, 'USERNAME_EXISTS');
    }

    const userId = await insertUser(connection, data.username, passwordHash);

    await insertUserInfo(connection, userId, data.firstName, data.middleName, data.lastName);

    await connection.commit();
  } catch (error) {
    await connection.rollback();

    // Handle a duplicate username created concurrently.
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ER_DUP_ENTRY'
    ) {
      throw new RegistrationError('This username is already taken.', 409, 'USERNAME_EXISTS');
    }

    throw error;
  } finally {
    connection.release();
  }
}

export async function login(data: LoginRequest): Promise<{
  accessToken: string;
  user: { userId: number; username: string; role: UserRole; authorityTypeId: number | null };
  mustResetPassword: boolean;
}> {
  const connection = await pool.getConnection();

  try {
    const user = await findUserForLogin(connection, data.username);

    if (!user || !(await compare(data.password, user.PasswordHash))) {
      throw new AuthenticationError();
    }

    const authenticatedUser = {
      userId: user.U_ID,
      username: user.Username,
      role: user.UserType,
      authorityTypeId: user.AuthorityTypeID,
    } as const;

    return {
      accessToken: createAccessToken(authenticatedUser),
      user: authenticatedUser,
      mustResetPassword: user.IsUpdated === 0,
    };
  } finally {
    connection.release();
  }
}

export async function resetPassword(userId: number, data: PasswordResetRequest): Promise<void> {
  const user = await findActiveUserById(userId);

  if (!user || !(await compare(data.currentPassword, user.PasswordHash))) {
    throw new AuthenticationError('The current password is incorrect.');
  }

  const passwordHash = await bcrypt.hash(data.newPassword, 12);
  const updated = await updatePassword(userId, passwordHash);
  if (!updated) {
    throw new AuthenticationError('The account is no longer active.');
  }
}
