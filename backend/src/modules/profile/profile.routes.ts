import { Router } from 'express';
import { authenticate } from '../../middlewares/authentication';
import { authorizePermission } from '../../middlewares/authorization';
import { PERMISSIONS } from '../auth/permissions';
import { getOwnProfile, updateOwnProfileController } from './profile.controller';
import { validateProfileUpdate } from './profile.validation';

const profileRouter = Router();

profileRouter.get(
  '/me',
  authenticate,
  authorizePermission(PERMISSIONS.PROFILE_READ_OWN),
  getOwnProfile,
);

profileRouter.patch(
  '/me',
  authenticate,
  authorizePermission(PERMISSIONS.PROFILE_UPDATE_OWN),
  validateProfileUpdate,
  updateOwnProfileController,
);

export { profileRouter };
