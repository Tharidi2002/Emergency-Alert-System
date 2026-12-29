import type { Request, Response, NextFunction } from 'express';
import {
  findAuthorityTeamAssignments,
  findResponderAssignments,
} from './operations.repository';
import { recordAuditEvent } from '../audit/audit.service';
import { auditEventFromRequest } from '../audit/audit.types';

export async function getAuthorityTeamAssignments(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = request.auth;
    if (!user) {
      next(new Error('Authentication context is missing.'));
      return;
    }

    if (user.role === 'Government_Officer' && user.authorityTypeId === null) {
      response.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'A government officer must belong to an authority.',
      });
      return;
    }

    const assignments = await findAuthorityTeamAssignments(
      user.role === 'Administrator' ? null : user.authorityTypeId,
    );
    await recordAuditEvent(
      auditEventFromRequest(request, {
        actionCode: 'operations.authority.teams.read',
        targetType: 'authority_team_assignments',
        targetId: user.authorityTypeId === null ? 'all' : String(user.authorityTypeId),
        description: 'Authority team assignments viewed.',
        metadata: { resultCount: assignments.length },
      }),
    );
    response.status(200).json({ success: true, data: assignments });
  } catch (error) {
    next(error);
  }
}

export async function getResponderAssignments(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = request.auth;
    if (!user) {
      next(new Error('Authentication context is missing.'));
      return;
    }

    const assignments = await findResponderAssignments(user.userId);
    await recordAuditEvent(
      auditEventFromRequest(request, {
        actionCode: 'operations.team.assignments.read_own',
        targetType: 'team_assignments',
        targetId: String(user.userId),
        description: 'Own responder assignments viewed.',
        metadata: { resultCount: assignments.length },
      }),
    );
    response.status(200).json({ success: true, data: assignments });
  } catch (error) {
    next(error);
  }
}
