import { auditPool } from '../../config/audit-db';
import type { AuditEvent } from './audit.types';
import type { RowDataPacket } from 'mysql2/promise';

export interface AuditLog extends RowDataPacket {
  AuditID: number;
  ActorUserID: number | null;
  ActorUsername: string | null;
  ActorRole: string | null;
  ActionCode: string;
  TargetType: string | null;
  TargetID: string | null;
  Description: string | null;
  IPAddress: string | null;
  UserAgent: string | null;
  RequestID: string | null;
  Metadata: unknown;
  IsSuccessful: number;
  CreatedAt: Date;
}

export async function insertAuditLog(event: AuditEvent): Promise<void> {
  await auditPool.execute(
    `INSERT INTO audit_logs (
      ActorUserID,
      ActorUsername,
      ActorRole,
      ActionCode,
      TargetType,
      TargetID,
      Description,
      IPAddress,
      UserAgent,
      RequestID,
      Metadata,
      IsSuccessful
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      event.actorUserId ?? null,
      event.actorUsername ?? null,
      event.actorRole ?? null,
      event.actionCode,
      event.targetType ?? null,
      event.targetId ?? null,
      event.description ?? null,
      event.ipAddress ?? null,
      event.userAgent ?? null,
      event.requestId ?? null,
      event.metadata ? JSON.stringify(event.metadata) : null,
      event.isSuccessful === false ? 0 : 1,
    ],
  );
}

export async function findAuditLogs(limit: number, offset: number): Promise<AuditLog[]> {
  const [rows] = await auditPool.query<AuditLog[]>(
    `SELECT AuditID, ActorUserID, ActorUsername, ActorRole, ActionCode,
            TargetType, TargetID, Description, IPAddress, UserAgent,
            RequestID, Metadata, IsSuccessful, CreatedAt
     FROM audit_logs
     ORDER BY CreatedAt DESC, AuditID DESC
     LIMIT ? OFFSET ?`,
    [limit, offset],
  );

  return rows;
}
