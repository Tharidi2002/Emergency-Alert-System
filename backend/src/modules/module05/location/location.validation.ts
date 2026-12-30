import type { NextFunction, Request, Response } from 'express';

export type LocationSource = 'GPS' | 'Manual';

export interface LocationConsentRequest {
  consentGranted: boolean;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  source?: LocationSource;
}

export function validateLocationConsent(req: Request, res: Response, next: NextFunction): void {
  const body = req.body;
  const consentGranted = body?.consentGranted;

  if (typeof consentGranted !== 'boolean') {
    res.status(400).json({ success: false, message: 'consentGranted must be a boolean.' });
    return;
  }

  const latitude = body.latitude;
  const longitude = body.longitude;
  const accuracyMeters = body.accuracyMeters;
  const source = body.source;

  const hasLocation = latitude !== undefined || longitude !== undefined || accuracyMeters !== undefined || source !== undefined;

  if (consentGranted || hasLocation) {
    if (
      typeof latitude !== 'number' ||
      latitude < -90 ||
      latitude > 90 ||
      typeof longitude !== 'number' ||
      longitude < -180 ||
      longitude > 180
    ) {
      res.status(400).json({
        success: false,
        message: 'Valid latitude and longitude are required when location is enabled.',
      });
      return;
    }

    if (accuracyMeters !== undefined && (typeof accuracyMeters !== 'number' || accuracyMeters < 0)) {
      res.status(400).json({ success: false, message: 'accuracyMeters must be a positive number.' });
      return;
    }

    if (source !== 'GPS' && source !== 'Manual') {
      res.status(400).json({ success: false, message: 'source must be GPS or Manual.' });
      return;
    }

    if (!consentGranted && source !== 'Manual') {
      res.status(400).json({ success: false, message: 'GPS location requires location permission.' });
      return;
    }
  }

  req.body = {
    consentGranted,
    ...(hasLocation
      ? { latitude, longitude, accuracyMeters, source }
      : {}),
  } satisfies LocationConsentRequest;
  next();
}
