import type { NextFunction, Request, Response } from 'express';
import { findNearbyCivilians, getAlertRadius } from './civilian.service';

// Tells the admin how many civilians are near a disaster.
// It sends only the number, because people's locations are private.
// TEMPORARY: anyone can open this. Only admins should, once login is ready.
export async function countNearbyCivilians(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const disasterId = Number(request.params.id);

  try {
    const radiusMeters = await getAlertRadius(disasterId);
    const civilians = await findNearbyCivilians(disasterId, radiusMeters);
    response.json({ radiusMeters, civilians: civilians.length });
  } catch (error) {
    next(error);
  }
}
