import { Router } from 'express';
import { healthRouter } from '../modules/health/health.routes';
import { authRouter } from '../modules/auth/auth.routes';
import { operationsRouter } from '../modules/operations/operations.routes';
import { auditRouter } from '../modules/audit/audit.routes';
import { profileRouter } from '../modules/profile/profile.routes';
import { accountRouter } from '../modules/account/account.routes';
import { locationRouter } from '../modules/location/location.routes';
import { notificationsRouter } from '../modules/notifications/notifications.routes';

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
