import { Router } from 'express';
import { authenticate } from '../middlewares/authentication';
import { authorizePermission } from '../middlewares/authorization';
import { PERMISSIONS } from '../auth/permissions';
import { getAuditLogs } from './audit.controller';

const auditRouter = Router();

auditRouter.get('/logs', authenticate, authorizePermission(PERMISSIONS.USERS_MANAGE), getAuditLogs);

export { auditRouter };
