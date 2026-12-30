import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../../../config/db';
import type { UserRole } from './auth.types';

interface PermissionRow extends RowDataPacket {
  PermissionID: number;
}

export async function hasRolePermission(
  role: UserRole,
  permissionCode: string,
): Promise<boolean> {
  const [rows] = await pool.execute<PermissionRow[]>(
    `SELECT p.PermissionID
     FROM role_permissions rp
     INNER JOIN permissions p ON p.PermissionID = rp.PermissionID
     WHERE rp.UserType = ? AND p.PermissionCode = ?
     LIMIT 1`,
    [role, permissionCode],
  );

  return rows.length > 0;
}
