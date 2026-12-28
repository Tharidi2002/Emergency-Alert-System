import type { NextFunction, Request, Response } from 'express';
import { recordAuditEvent } from '../audit/audit.service';
import { auditEventFromRequest } from '../audit/audit.types';
import { findLocationConsent, saveLocationConsent } from './location.repository';
import type { LocationConsentRequest } from './location.validation';

export async function getLocationConsent(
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

    const consent = await findLocationConsent(userId);
    response.status(200).json({ success: true, data: consent });
  } catch (error) {
    next(error);
  }
}

export async function saveLocationConsentController(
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

    const data = request.body as LocationConsentRequest;
    await saveLocationConsent(userId, data);
    await recordAuditEvent(
      auditEventFromRequest(request, {
        actionCode: data.consentGranted ? 'location.consent.granted' : 'location.consent.denied',
        targetType: 'user_location',
        targetId: String(userId),
        description: data.consentGranted
          ? 'User granted location tracking consent.'
          : 'User denied location tracking consent.',
        metadata: { source: data.source ?? null },
      }),
    );
    response.status(200).json({ success: true, message: 'Location preference saved.' });
  } catch (error) {
    next(error);
  }
}
