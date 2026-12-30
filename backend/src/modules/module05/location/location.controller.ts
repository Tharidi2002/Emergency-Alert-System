import type { NextFunction, Request, Response } from 'express';
import { recordAuditEvent } from '../../module07/audit/audit.service';
import { auditEventFromRequest } from '../../module07/audit/audit.types';
import {
  findLocationConsent,
  findEmergencyLocations,
  findResponseTeamLocations,
  hasEnabledLocationSharing,
  saveLocationConsent,
  saveLocationUpdate,
} from './location.repository';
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
    const manuallyRegistered = !data.consentGranted && data.source === 'Manual';
    await recordAuditEvent(
      auditEventFromRequest(request, {
        actionCode: manuallyRegistered
          ? 'location.registered.updated'
          : data.consentGranted
            ? 'location.consent.granted'
            : 'location.consent.denied',
        targetType: 'user_location',
        targetId: String(userId),
        description: manuallyRegistered
          ? 'User updated their manually registered location without enabling GPS tracking.'
          : data.consentGranted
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

export async function saveTeamLocationUpdate(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = request.auth;
    if (!user) {
      response.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }
    if (user.role !== 'Emergency_Team') {
      response.status(403).json({ success: false, message: 'Only emergency teams can submit team location updates.' });
      return;
    }

    const data = request.body as LocationConsentRequest;
    if (!data.consentGranted || data.source !== 'GPS') {
      response.status(400).json({ success: false, message: 'Team location updates require enabled GPS sharing.' });
      return;
    }
    if (!(await hasEnabledLocationSharing(user.userId))) {
      response.status(403).json({ success: false, message: 'Location sharing consent must be enabled before sending updates.' });
      return;
    }

    await saveLocationUpdate(user.userId, data);
    response.status(200).json({ success: true, message: 'Team location update received.' });
  } catch (error) {
    next(error);
  }
}

export async function getResponseTeamLocations(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = request.auth;
    if (!user) {
      response.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }
    if (user.role !== 'Government_Officer' || user.authorityTypeId === null) {
      response.status(403).json({ success: false, message: 'Only government officers can view their response team locations.' });
      return;
    }

    const locations = await findResponseTeamLocations(user.authorityTypeId);
    await recordAuditEvent(
      auditEventFromRequest(request, {
        actionCode: 'authority.teams.locations.read',
        targetType: 'response_team_locations',
        targetId: String(user.authorityTypeId),
        description: 'Response team locations viewed.',
        metadata: { resultCount: locations.length },
      }),
    );
    response.status(200).json({ success: true, data: locations });
  } catch (error) {
    next(error);
  }
}

export async function getEmergencyLocations(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (request.auth?.role !== 'Civilian') {
      response.status(403).json({ success: false, message: 'Only civilians can access emergency locations.' });
      return;
    }

    const rawDisasterId = request.query.disasterId;
    const disasterId = rawDisasterId === undefined ? undefined : Number(rawDisasterId);
    if (disasterId !== undefined && (!Number.isInteger(disasterId) || disasterId < 1)) {
      response.status(400).json({ success: false, message: 'disasterId must be a positive integer.' });
      return;
    }

    const locations = await findEmergencyLocations(disasterId);
    response.status(200).json({ success: true, data: locations });
  } catch (error) {
    next(error);
  }
}
