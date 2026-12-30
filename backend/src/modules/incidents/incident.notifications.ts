// Tells the admins when a civilian sends a new report (FR-DR-06, US-DR-003).

import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { sendPush, type Device } from '../emergency-alerts/push.service';

// Saves one notification for all admins, linked to the report.
async function saveNotification(
  incidentId: number,
  reportName: string,
  userId: number,
): Promise<void> {
  const connection = await pool.getConnection();
  try {
    // A transaction saves both rows together, or none if something fails.
    await connection.beginTransaction();
    const [result] = await connection.query<ResultSetHeader>(
      `INSERT INTO notifications (CreatedBy, Message, Event, IN_ID)
       VALUES (?, ?, 'Incident_Alert', ?)`,
      [userId, `New incident report: ${reportName}`, incidentId],
    );
    // This row says who should see the notification.
    await connection.query(
      `INSERT INTO notification_user_types (NF_ID, UserType) VALUES (?, 'Administrator')`,
      [result.insertId],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Sends a push message to every admin's devices, so they see it without DMEAS on the screen.
async function pushToAdmins(reportName: string): Promise<void> {
  const [devices] = await pool.query<(Device & RowDataPacket)[]>(
    `SELECT d.DeviceToken AS token, d.Platform AS platform
     FROM user_devices d
     JOIN users u ON u.U_ID = d.U_ID AND u.IsDeleted = 0
     JOIN user_info i ON i.U_ID = d.U_ID AND i.UserType = 'Administrator'
     WHERE d.IsActive = 1`,
  );
  // allSettled keeps going when one device fails, for example an old one.
  const results = await Promise.allSettled(
    devices.map((device) => sendPush(device, reportName, 'New incident report')),
  );
  const failed = results.filter((result) => result.status === 'rejected');
  if (failed.length > 0) {
    console.error(`Push to admins failed for ${failed.length} device(s):`, failed[0].reason);
  }
}

// The report is already saved, so a failed notification must not show the civilian an error.
export async function notifyAdmins(
  incidentId: number,
  reportName: string,
  userId: number,
): Promise<void> {
  try {
    await saveNotification(incidentId, reportName, userId);
  } catch (error) {
    console.error(`Could not notify the admins about report ${incidentId}:`, error);
  }
  // Not waiting here, so a slow Firebase does not keep the civilian waiting.
  void pushToAdmins(reportName).catch((error) => {
    console.error(`Could not send a push about report ${incidentId}:`, error);
  });
}

export interface AdminNotification {
  id: number;
  message: string;
  incidentId: number;
  createdAt: string;
  viewed: boolean;
}

// Gets the admin's notifications, newest first.
// A notification leaves the list when its report is verified or rejected.
export async function getAdminNotifications(): Promise<AdminNotification[]> {
  // "Z" marks the time as UTC, because the database saves UTC.
  const [rows] = await pool.query<(AdminNotification & RowDataPacket)[]>(
    `SELECT n.NF_ID AS id, n.Message AS message, n.IN_ID AS incidentId,
            DATE_FORMAT(n.CreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
            i.ViewedAt IS NOT NULL AS viewed
     FROM notifications n
     JOIN notification_user_types u ON u.NF_ID = n.NF_ID AND u.UserType = 'Administrator'
     JOIN incidents i ON i.IN_ID = n.IN_ID
     WHERE n.Event = 'Incident_Alert' AND i.IsDeleted = 0
       AND i.IN_ID NOT IN (SELECT IN_ID FROM disaster_incidents)
     ORDER BY n.NF_ID DESC`,
  );
  // MySQL sends 1 or 0, so change it to true or false.
  return rows.map((row) => ({ ...row, viewed: Boolean(row.viewed) }));
}

// Saves who opened the report first, and when. The number on the bell then goes down.
export async function markViewed(incidentId: number, adminId: number): Promise<void> {
  await pool.query(
    `UPDATE incidents SET ViewedBy = ?, ViewedAt = CURRENT_TIMESTAMP
     WHERE IN_ID = ? AND ViewedAt IS NULL AND IsDeleted = 0`,
    [adminId, incidentId],
  );
}
