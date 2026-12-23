import { Router } from 'express';
import { healthRouter } from '../modules/health/health.routes';
import { reportsRouter } from '../modules/reports/reports.routes';
import { statusRouter } from '../modules/status/status.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/status', statusRouter);
apiRouter.use('/reports', reportsRouter);

export { apiRouter };
