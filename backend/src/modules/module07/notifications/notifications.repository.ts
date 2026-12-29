import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../../../config/db';
import type { DeviceTokenRequest } from './notifications.validation';

export interface NotificationRow extends RowDataPacket {
  notificationId: number;
  message: string;
  event: string;
  createdAt: Date;
}

export async function saveDeviceToken(userId: number, data: DeviceTokenRequest): Promise<void> {
  await pool.execute(
    `INSERT INTO user_devices (U_ID, DeviceToken, Platform, IsActive, CreatedAt, LastSeenAt)
     VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON DUPLICATE KEY UPDATE
       U_ID = VALUES(U_ID), Platform = VALUES(Platform), IsActive = 1,
       LastSeenAt = CURRENT_TIMESTAMP`,
    [userId, data.token, data.platform],
  );
}

export async function findNotificationsForUser(
  userType: string,
  limit = 50,
): Promise<NotificationRow[]> {
  const [rows] = await pool.query<NotificationRow[]>(
    `SELECT n.NF_ID AS notificationId,
            n.Message AS message,
            n.Event AS event,
            n.CreatedAt AS createdAt
     FROM notifications n
     INNER JOIN notification_user_types nut ON nut.NF_ID = n.NF_ID
     WHERE nut.UserType IN (?, 'All')
     ORDER BY n.CreatedAt DESC, n.NF_ID DESC
     LIMIT ?`,
    [userType, limit],
  );
  return rows;
}
