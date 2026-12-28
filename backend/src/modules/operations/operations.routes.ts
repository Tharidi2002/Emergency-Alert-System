import { Router } from 'express';
import { authenticate } from '../../middlewares/authentication';
import { authorizePermission } from '../../middlewares/authorization';
import { PERMISSIONS } from '../auth/permissions';
import {
  getAuthorityTeamAssignments,
  getResponderAssignments,
} from './operations.controller';

const operationsRouter = Router();

operationsRouter.get(
  '/authority/team-assignments',
  authenticate,
  authorizePermission(PERMISSIONS.AUTHORITY_TEAMS_READ),
  getAuthorityTeamAssignments,
);

operationsRouter.get(
  '/responder/assignments',
  authenticate,
  authorizePermission(PERMISSIONS.TEAM_ASSIGNMENTS_READ_OWN),
  getResponderAssignments,
);

export { operationsRouter };
