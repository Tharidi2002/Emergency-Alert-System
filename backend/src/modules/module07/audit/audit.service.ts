import { insertAuditLog } from './audit.repository';
import type { AuditEvent } from './audit.types';

export async function recordAuditEvent(event: AuditEvent): Promise<void> {
  await insertAuditLog(event);
}
