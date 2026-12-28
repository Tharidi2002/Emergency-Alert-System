import { Router } from 'express';
import { authenticate } from '../../middlewares/authentication';
import { authorizeCivilian } from '../../middlewares/authorization';
import {
  confirmAccountDeletion,
  requestAccountDeletion,
} from './account.controller';
import { validateDeletionConfirmation } from './account.validation';

const accountRouter = Router();

accountRouter.post(
  '/deletion-request',
  authenticate,
  authorizeCivilian(),
  requestAccountDeletion,
);

accountRouter.post(
  '/deletion-confirm',
  authenticate,
  authorizeCivilian(),
  validateDeletionConfirmation,
  confirmAccountDeletion,
);

export { accountRouter };
