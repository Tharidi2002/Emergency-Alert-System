import { Router } from 'express';
import { communicationRouter } from '../modules/communication/communication.routes';
import { healthRouter } from '../modules/health/health.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/m08', communicationRouter);

export { apiRouter };
