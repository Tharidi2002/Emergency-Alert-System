import { Router } from 'express';
import { communicationRouter } from '../modules/communication/communication.routes';
import { healthRouter } from '../modules/health/health.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
// Keep Communication and Collaboration endpoints grouped under /api/m08.
apiRouter.use('/m08', communicationRouter);

export { apiRouter };
