import type { Request } from 'express';

export interface AuditEvent {
  actorUserId?: number | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  actionCode: string;
  targetType?: string | null;
  targetId?: string | null;
  description?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown> | null;
  isSuccessful?: boolean;
}

export function auditEventFromRequest(
  request: Request,
  event: Omit<AuditEvent, 'ipAddress' | 'userAgent' | 'requestId'>,
): AuditEvent {
  return {
    ...event,
    actorUserId: event.actorUserId ?? request.auth?.userId ?? null,
    actorUsername: event.actorUsername ?? request.auth?.username ?? null,
    actorRole: event.actorRole ?? request.auth?.role ?? null,
    ipAddress: request.ip || null,
    userAgent: request.get('user-agent') || null,
    requestId: request.get('x-request-id') || null,
  };
}
