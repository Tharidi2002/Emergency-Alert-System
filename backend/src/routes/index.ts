import { Router } from 'express';
import { communicationRouter } from '../modules/communication/communication.routes';
import { civilianRouter } from '../modules/emergency-alerts/civilian.routes';
import { healthRouter } from '../modules/health/health.routes';
import { incidentRouter } from '../modules/incidents/incident.routes';
import { locationRouter } from '../modules/module05/location/location.routes';
import { accountRouter } from '../modules/module07/account/account.routes';
import { auditRouter } from '../modules/module07/audit/audit.routes';
import { authRouter } from '../modules/module07/auth/auth.routes';
import { notificationsRouter } from '../modules/module07/notifications/notifications.routes';
import { operationsRouter } from '../modules/module07/operations/operations.routes';
import { profileRouter } from '../modules/module07/profile/profile.routes';
import { reportsRouter } from '../modules/reports/reports.routes';
import { statusRouter } from '../modules/status/status.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/incidents', incidentRouter);
apiRouter.use('/alerts', civilianRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/operations', operationsRouter);
apiRouter.use('/audit', auditRouter);
apiRouter.use('/profile', profileRouter);
apiRouter.use('/account', accountRouter);
apiRouter.use('/location', locationRouter);
apiRouter.use('/notifications', notificationsRouter);
// Keep Communication and Collaboration endpoints grouped under /api/m08.
apiRouter.use('/m08', communicationRouter);
apiRouter.use('/status', statusRouter);
apiRouter.use('/reports', reportsRouter);

export { apiRouter };
