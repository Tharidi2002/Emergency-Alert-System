import type { NextFunction, Request, Response } from 'express';
import { recordAuditEvent } from '../audit/audit.service';
import { auditEventFromRequest } from '../audit/audit.types';
import { findNotificationsForUser, saveDeviceToken } from './notifications.repository';
import type { DeviceTokenRequest } from './notifications.validation';

export async function registerDevice(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!request.auth) {
      response.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }
    await saveDeviceToken(request.auth.userId, request.body as DeviceTokenRequest);
    response.status(204).send();
  } catch (error) { next(error); }
}

export async function getNotifications(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!request.auth) {
      response.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }
    const data = await findNotificationsForUser(request.auth.role);
    await recordAuditEvent(auditEventFromRequest(request, {
      actionCode: 'notifications.read',
      targetType: 'notifications',
      description: 'Notifications viewed.',
      metadata: { resultCount: data.length },
    }));
    response.status(200).json({ success: true, data });
  } catch (error) { next(error); }
}
