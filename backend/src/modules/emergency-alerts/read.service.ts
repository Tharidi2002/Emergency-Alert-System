// Remembers which alerts a civilian has read, so they do not pop up again.
// Each read alert is one row in the audit log, because "notifications" has no place for it.

import type { RowDataPacket } from 'mysql2/promise';
import { auditPool } from '../module07/config/audit-db';

// The name of this action in the audit log.
const ACTION = 'alert.read';

export async function getReadAlertIds(userId: number): Promise<Set<number>> {
  try {
    const [rows] = await auditPool.query<RowDataPacket[]>(
      'SELECT TargetID AS id FROM audit_logs WHERE ActorUserID = ? AND ActionCode = ?',
      [userId, ACTION],
    );
    return new Set(rows.map((row) => Number(row.id)));
  } catch (error) {
    // It is safer to show an alert twice than not at all.
    console.error('Could not check which alerts were read:', error);
    return new Set();
  }
}

// Saves one row for each alert the person has read.
export async function saveReadAlerts(userId: number, alertIds: number[]): Promise<void> {
  if (alertIds.length === 0) return;
  await auditPool.query(
    `INSERT INTO audit_logs (ActorUserID, ActionCode, TargetType, TargetID, IsSuccessful)
     VALUES ?`,
    [alertIds.map((id) => [userId, ACTION, 'notification', String(id), true])],
  );
}
