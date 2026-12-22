import { Router } from 'express';
import { healthRouter } from '../modules/health/health.routes';
import { incidentRouter } from '../modules/incidents/incident.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/incidents', incidentRouter);

export { apiRouter };
