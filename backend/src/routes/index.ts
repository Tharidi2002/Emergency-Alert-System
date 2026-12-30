import { Router } from 'express';
import { healthRouter } from '../modules/health/health.routes';
import { authRouter } from '../modules/module07/auth/auth.routes';
import { operationsRouter } from '../modules/module07/operations/operations.routes';
import { auditRouter } from '../modules/module07/audit/audit.routes';
import { profileRouter } from '../modules/module07/profile/profile.routes';
import { accountRouter } from '../modules/module07/account/account.routes';
import { locationRouter } from '../modules/module05/location/location.routes';
import { notificationsRouter } from '../modules/module07/notifications/notifications.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/operations', operationsRouter);
apiRouter.use('/audit', auditRouter);
apiRouter.use('/profile', profileRouter);
apiRouter.use('/account', accountRouter);
apiRouter.use('/location', locationRouter);
apiRouter.use('/notifications', notificationsRouter);

export { apiRouter };
