// Sends an alert to each civilian, and records who got it (FR-AN-08, US-AN-003).

import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { auditPool } from '../module07/config/audit-db';
import { sendPush } from './push.service';

// The name of this action in the audit log.
const ACTION = 'alert.delivery';

interface Alert {
  id: number;
  disasterId: number;
  message: string;
}

// Tries all the devices of one civilian. Returns null if it worked, or the reason if it failed.
async function sendToDevices(tokens: string[], message: string): Promise<string | null> {
  if (tokens.length === 0) return 'This person has no registered device.';

  const results = await Promise.allSettled(tokens.map((token) => sendPush(token, message)));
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
  const [devices] = await pool.query<RowDataPacket[]>(
    'SELECT U_ID AS userId, DeviceToken AS token FROM user_devices WHERE IsActive = 1 AND U_ID IN (?)',
    [civilianIds],
  );

  const records = await Promise.all(
    civilianIds.map(async (userId) => {
      const tokens = devices.filter((device) => device.userId === userId).map(({ token }) => token);
      const reason = await sendToDevices(tokens, alert.message);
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
  sent: boolean;
  reason: string | null;
  triedAt: string;
}

// Gets the delivery records of a disaster's alert for the admin.
export async function getDeliveries(disasterId: number): Promise<Delivery[]> {
  // "Z" marks the time as UTC, because the database saves UTC.
  const [rows] = await auditPool.query<RowDataPacket[]>(
    `SELECT TargetID AS userId, IsSuccessful AS sent,
            NULLIF(JSON_UNQUOTE(JSON_EXTRACT(Metadata, '$.reason')), 'null') AS reason,
            DATE_FORMAT(CreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS triedAt
     FROM audit_logs
     WHERE ActionCode = ? AND JSON_EXTRACT(Metadata, '$.disasterId') = ?
     ORDER BY AuditID`,
    [ACTION, disasterId],
  );
  return rows.map((row) => ({
    userId: Number(row.userId),
    sent: Boolean(row.sent),
    reason: row.reason,
    triedAt: row.triedAt,
  }));
}
