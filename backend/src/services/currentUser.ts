// Helpers for the person who is logged in.

import type { Request } from 'express';
import { recordAuditEvent } from '../modules/module07/audit/audit.service';
import { auditEventFromRequest, type AuditEvent } from '../modules/module07/audit/audit.types';

// The ID of the logged-in person. "authenticate" must run before this.
export function getUserId(request: Request): number {
  if (!request.auth) throw new Error('Nobody is logged in.');
  return request.auth.userId;
}

// Writes an action to the audit log: who did it, what they did, and when.
// The action is already done, so a problem here must not show the user an error.
export async function writeAudit(request: Request, event: AuditEvent): Promise<void> {
  try {
    await recordAuditEvent(auditEventFromRequest(request, event));
  } catch (error) {
    console.error(`Could not write "${event.actionCode}" to the audit log:`, error);
  }
}
