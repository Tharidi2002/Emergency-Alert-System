import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../../config/db';
import type { ProfileUpdateRequest } from './profile.validation';

export interface PersonalProfile extends RowDataPacket {
  userId: number;
  username: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  userType: string;
  authorityTypeId: number | null;
}

export async function findOwnProfile(userId: number): Promise<PersonalProfile | null> {
  const [rows] = await pool.query<PersonalProfile[]>(
    `SELECT u.U_ID AS userId,
            u.Username AS username,
            ui.F_Name AS firstName,
            ui.M_Name AS middleName,
            ui.L_Name AS lastName,
            ui.UserType AS userType,
            ui.AuthorityTypeID AS authorityTypeId
     FROM users u
     INNER JOIN user_info ui ON ui.U_ID = u.U_ID
     WHERE u.U_ID = ? AND u.IsDeleted = 0
     LIMIT 1`,
    [userId],
  );

  return rows[0] ?? null;
}

export async function updateOwnProfile(
  userId: number,
  update: ProfileUpdateRequest,
): Promise<boolean> {
  const fields: string[] = [];
  const values: Array<string | null | number> = [];

  if (update.firstName !== undefined) {
    fields.push('F_Name = ?');
    values.push(update.firstName);
  }
  if (update.middleName !== undefined) {
    fields.push('M_Name = ?');
    values.push(update.middleName);
  }
  if (update.lastName !== undefined) {
    fields.push('L_Name = ?');
    values.push(update.lastName);
  }

  values.push(userId);
  const [result] = await pool.execute<ResultSetHeader>(
    `UPDATE user_info SET ${fields.join(', ')} WHERE U_ID = ?`,
    values,
  );

  return result.affectedRows > 0;
}
