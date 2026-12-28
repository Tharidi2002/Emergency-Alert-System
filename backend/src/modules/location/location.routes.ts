import { Router } from 'express';
import { authenticate } from '../../middlewares/authentication';
import { getLocationConsent, saveLocationConsentController } from './location.controller';
import { validateLocationConsent } from './location.validation';

const locationRouter = Router();

locationRouter.get('/consent', authenticate, getLocationConsent);
locationRouter.post(
  '/consent',
  authenticate,
  validateLocationConsent,
  saveLocationConsentController,
);

export { locationRouter };
