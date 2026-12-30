import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../../config/db';
import type { UserRole } from './auth.types';

interface UserRow extends RowDataPacket {
  U_ID: number;
}

export interface LoginUserRow extends RowDataPacket {
  U_ID: number;
  Username: string;
  PasswordHash: string;
  UserType: UserRole;
  AuthorityTypeID: number | null;
  IsUpdated: number;
}

export async function findUserForLogin(
  connection: PoolConnection,
  username: string,
): Promise<LoginUserRow | null> {
  const [rows] = await connection.execute<LoginUserRow[]>(
    `SELECT u.U_ID, u.Username, u.PasswordHash, ui.UserType, ui.AuthorityTypeID, u.IsUpdated
     FROM users u
     INNER JOIN user_info ui ON ui.U_ID = u.U_ID
     WHERE u.Username = ? AND u.AccAval = 1 AND u.IsDeleted = 0
     LIMIT 1`,
    [username],
  );

  return rows[0] ?? null;
}

export async function findActiveUserById(userId: number): Promise<LoginUserRow | null> {
  const [rows] = await pool.query<LoginUserRow[]>(
    `SELECT u.U_ID, u.Username, u.PasswordHash, ui.UserType, ui.AuthorityTypeID, u.IsUpdated
     FROM users u
     INNER JOIN user_info ui ON ui.U_ID = u.U_ID
     WHERE u.U_ID = ? AND u.AccAval = 1 AND u.IsDeleted = 0
     LIMIT 1`,
    [userId],
  );

  return rows[0] ?? null;
}

export async function updatePassword(userId: number, passwordHash: string): Promise<boolean> {
  const [result] = await pool.execute<ResultSetHeader>(
    `UPDATE users
     SET PasswordHash = ?, IsUpdated = 1, LastPassUpdate = CURRENT_TIMESTAMP
     WHERE U_ID = ? AND AccAval = 1 AND IsDeleted = 0`,
    [passwordHash, userId],
  );

  return result.affectedRows > 0;
}

export async function findUserByUsername(
  connection: PoolConnection,
  username: string,
): Promise<boolean> {
  const [rows] = await connection.execute<UserRow[]>(
    'SELECT U_ID FROM users WHERE Username = ? LIMIT 1',
    [username],
  );

  return rows.length > 0;
}

export async function insertUser(
  connection: PoolConnection,
  username: string,
  passwordHash: string,
): Promise<number> {
  const [result] = await connection.execute<ResultSetHeader>(
    `INSERT INTO users (
      Username,
      PasswordHash,
      IsUpdated,
      LastPassUpdate,
      AccAval,
      LastAvalChange,
      IsDeleted,
      DeletedAt,
      DeletionReason
    ) VALUES (?, ?, 1, CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP, 0, NULL, NULL)`,
    [username, passwordHash],
  );

  return result.insertId;
}

export async function insertUserInfo(
  connection: PoolConnection,
  userId: number,
  firstName: string,
  middleName: string | null,
  lastName: string,
): Promise<void> {
  await connection.execute(
    `INSERT INTO user_info (
      U_ID,
      F_Name,
      M_Name,
      L_Name,
      UserType,
      ManagedBy,
      AuthorityTypeID
    ) VALUES (?, ?, ?, ?, 'Civilian', NULL, NULL)`,
    [userId, firstName, middleName, lastName],
  );
}
