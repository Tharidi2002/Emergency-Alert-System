import type { NextFunction, Request, Response } from 'express';
import { recordAuditEvent } from '../audit/audit.service';
import { auditEventFromRequest } from '../audit/audit.types';
import {
  createDeletionConfirmationToken,
  verifyDeletionConfirmationToken,
} from '../auth/auth.token';
import { deactivateAccount } from './account.repository';
import type { DeletionConfirmationRequest } from './account.validation';

export async function requestAccountDeletion(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = request.auth?.userId;
    if (!userId) {
      response.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }

    const confirmationToken = createDeletionConfirmationToken(userId);
    await recordAuditEvent(
      auditEventFromRequest(request, {
        actorUsername: null,
        actionCode: 'account.deletion.requested',
        targetType: 'user_account',
        targetId: String(userId),
        description: 'Account deletion was requested.',
        metadata: { confirmationRequired: true },
      }),
    );

    response.status(202).json({
      success: true,
      message: 'Account deletion requested. Confirm the deletion to deactivate the account.',
      confirmationToken,
      expiresInSeconds: 900,
    });
  } catch (error) {
    next(error);
  }
}

export async function confirmAccountDeletion(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = request.auth?.userId;
    if (!userId) {
      response.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }

    let tokenUserId: number;
    try {
      tokenUserId = verifyDeletionConfirmationToken(
        (request.body as DeletionConfirmationRequest).confirmationToken,
      );
    } catch {
      response.status(400).json({
        success: false,
        message: 'The deletion confirmation token is invalid or expired.',
      });
      return;
    }

    if (tokenUserId !== userId) {
      response.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'The confirmation token does not belong to this account.',
      });
      return;
    }

    const deactivated = await deactivateAccount(userId);
    if (!deactivated) {
      response.status(404).json({ success: false, message: 'Active account not found.' });
      return;
    }

    await recordAuditEvent(
      auditEventFromRequest(request, {
        actorUsername: null,
        actionCode: 'account.deletion.confirmed',
        targetType: 'user_account',
        targetId: String(userId),
        description: 'Account deletion was confirmed and the account was deactivated.',
        metadata: { personalIdentifiersAnonymized: true },
      }),
    );

    response.status(200).json({
      success: true,
      message: 'Your account has been deactivated and personal profile identifiers anonymized.',
    });
  } catch (error) {
    next(error);
  }
}
