import { Router } from 'express';
import { authenticate } from '../../middlewares/authentication';
import { authorizePermission } from '../../middlewares/authorization';
import { PERMISSIONS } from '../auth/permissions';
import { getAuditLogs } from './audit.controller';

const auditRouter = Router();

// Audit records are append-only. There is intentionally no public write route.
// Reading audit data is restricted to administrators through the existing admin permission.
auditRouter.get(
  '/logs',
  authenticate,
  authorizePermission(PERMISSIONS.USERS_MANAGE),
  getAuditLogs,
);

export { auditRouter };
