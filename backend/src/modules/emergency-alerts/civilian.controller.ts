import type { NextFunction, Request, Response } from 'express';
import { getAlertsForCivilian } from './alert.service';
import { findNearbyCivilians, getAlertRadius } from './civilian.service';

// TEMPORARY: the test civilian. Replace it with the logged-in user when login is ready.
const TEST_USER_ID = 1;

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

// Sends a civilian the alerts for the disasters near them.
export async function listMyAlerts(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getAlertsForCivilian(TEST_USER_ID));
  } catch (error) {
    next(error);
  }
}
