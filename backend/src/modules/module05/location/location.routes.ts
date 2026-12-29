import { Router } from 'express';
import { authenticate } from '../../module07/middlewares/authentication';
import { authorizePermission } from '../../module07/middlewares/authorization';
import { PERMISSIONS } from '../../module07/auth/permissions';
import {
  getLocationConsent,
  getEmergencyLocations,
  getResponseTeamLocations,
  saveLocationConsentController,
  saveTeamLocationUpdate,
} from './location.controller';
import { validateLocationConsent } from './location.validation';

const locationRouter = Router();

locationRouter.get('/consent', authenticate, getLocationConsent);
locationRouter.post(
  '/consent',
  authenticate,
  validateLocationConsent,
  saveLocationConsentController,
);
locationRouter.post('/team-update', authenticate, validateLocationConsent, saveTeamLocationUpdate);
locationRouter.get(
  '/response-teams',
  authenticate,
  authorizePermission(PERMISSIONS.AUTHORITY_TEAMS_READ),
  getResponseTeamLocations,
);
locationRouter.get('/emergency', authenticate, getEmergencyLocations);

export { locationRouter };
