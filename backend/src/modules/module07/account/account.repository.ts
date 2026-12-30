import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { pool } from '../../../config/db';

export async function deactivateAccount(userId: number): Promise<boolean> {
  const connection: PoolConnection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    // marks the account as deleted keeping the historical recodes
    const [userResult] = await connection.execute<ResultSetHeader>(
      `UPDATE users
       SET Username = CONCAT('deleted_', U_ID),
           AccAval = 0,
           IsDeleted = 1,
           DeletedAt = CURRENT_TIMESTAMP,
           DeletionReason = 'User requested account deletion',
           LastAvalChange = CURRENT_TIMESTAMP
       WHERE U_ID = ? AND IsDeleted = 0`,
      [userId],
    );

    if (userResult.affectedRows === 0) {
      await connection.rollback();
      return false;
    }

    // removes personal name from the active civilian account
    await connection.execute(
      `UPDATE user_info
       SET F_Name = 'Deleted', M_Name = NULL, L_Name = 'User'
       WHERE U_ID = ?`,
      [userId],
    );

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
