// Sends an alert to each civilian, and records who got it (FR-AN-08, US-AN-003).

import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { auditPool } from '../module07/config/audit-db';
import { sendPush, type Device } from './push.service';

// The name of this action in the audit log.
const ACTION = 'alert.delivery';

interface Alert {
  id: number;
  disasterId: number;
  message: string;
}

// Tries all the devices of one civilian. Returns null if it worked, or the reason if it failed.
async function sendToDevices(devices: Device[], message: string): Promise<string | null> {
  if (devices.length === 0) return 'This person has no registered device.';

  const results = await Promise.allSettled(devices.map((device) => sendPush(device, message)));
  // One device is enough, because the person has then seen the alert.
  if (results.some((result) => result.status === 'fulfilled')) return null;

  const failed = results[0] as PromiseRejectedResult;
  return failed.reason instanceof Error ? failed.reason.message : 'Unknown problem.';
}

// Sends the alert to every civilian in the list, and saves one record for each of them.
export async function deliverAlert(
  alert: Alert,
  civilianIds: number[],
  adminId: number,
): Promise<void> {
  const [devices] = await pool.query<(Device & { userId: number } & RowDataPacket)[]>(
    `SELECT U_ID AS userId, DeviceToken AS token, Platform AS platform
     FROM user_devices WHERE IsActive = 1 AND U_ID IN (?)`,
    [civilianIds],
  );

  const records = await Promise.all(
    civilianIds.map(async (userId) => {
      const ownDevices = devices.filter((device) => device.userId === userId);
      const reason = await sendToDevices(ownDevices, alert.message);
      const details = { alertId: alert.id, disasterId: alert.disasterId, reason };
      return [adminId, ACTION, 'user', String(userId), JSON.stringify(details), reason === null];
    }),
  );

  // Failures are saved too, so the admin can see them (NFR-REL-04).
  await auditPool.query(
    `INSERT INTO audit_logs
       (ActorUserID, ActionCode, TargetType, TargetID, Metadata, IsSuccessful)
     VALUES ?`,
    [records],
  );
}

export interface Delivery {
  userId: number;
  username: string;
  sent: boolean;
  reason: string | null; // Why it failed
  read: boolean; // True when the person pressed OK in the app
  triedAt: string;
}

// Gets the delivery records of a disaster's alert for the admin.
export async function getDeliveries(disasterId: number): Promise<Delivery[]> {
  // "Z" marks the time as UTC, because the database saves UTC.
  const [rows] = await auditPool.query<RowDataPacket[]>(
    `SELECT d.TargetID AS userId, d.IsSuccessful AS sent,
            NULLIF(JSON_UNQUOTE(JSON_EXTRACT(d.Metadata, '$.reason')), 'null') AS reason,
            EXISTS (SELECT 1 FROM audit_logs r
                    WHERE r.ActionCode = 'alert.read' AND r.ActorUserID = d.TargetID
                      AND r.TargetID = JSON_UNQUOTE(JSON_EXTRACT(d.Metadata, '$.alertId'))) AS wasRead,
            DATE_FORMAT(d.CreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS triedAt
     FROM audit_logs d
     WHERE d.ActionCode = ? AND JSON_EXTRACT(d.Metadata, '$.disasterId') = ?
     ORDER BY d.AuditID`,
    [ACTION, disasterId],
  );
  if (rows.length === 0) return [];

  // The names are in the main database, so they need their own query.
  const [users] = await pool.query<RowDataPacket[]>(
    'SELECT U_ID AS id, Username AS username FROM users WHERE U_ID IN (?)',
    [rows.map((row) => Number(row.userId))],
  );
  return rows.map((row) => ({
    userId: Number(row.userId),
    username: users.find(({ id }) => id === Number(row.userId))?.username ?? 'Unknown user',
    sent: Boolean(row.sent),
    reason: row.reason,
    read: Boolean(row.wasRead),
    triedAt: row.triedAt,
  }));
}
