import type { NextFunction, Request, Response } from 'express';
import { recordAuditEvent } from '../audit/audit.service';
import { auditEventFromRequest } from '../audit/audit.types';
import { findOwnProfile, updateOwnProfile } from './profile.repository';
import type { ProfileUpdateRequest } from './profile.validation';

export async function getOwnProfile(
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

    const profile = await findOwnProfile(userId);
    if (!profile) {
      response.status(404).json({ success: false, message: 'Profile not found.' });
      return;
    }

    await recordAuditEvent(
      auditEventFromRequest(request, {
        actionCode: 'profile.read_own',
        targetType: 'user_profile',
        targetId: String(userId),
        description: 'Personal profile viewed.',
      }),
    );

    response.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
}

export async function updateOwnProfileController(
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

    const update = request.body as ProfileUpdateRequest;
    const updated = await updateOwnProfile(userId, update);
    if (!updated) {
      response.status(404).json({ success: false, message: 'Profile not found.' });
      return;
    }

    const profile = await findOwnProfile(userId);
    await recordAuditEvent(
      auditEventFromRequest(request, {
        actionCode: 'profile.update_own',
        targetType: 'user_profile',
        targetId: String(userId),
        description: 'Personal profile updated.',
        metadata: { changedFields: Object.keys(update) },
      }),
    );

    response.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
}
