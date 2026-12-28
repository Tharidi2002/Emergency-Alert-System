import { Router } from 'express';
import { civilianRouter } from '../modules/emergency-alerts/civilian.routes';
import { healthRouter } from '../modules/health/health.routes';
import { incidentRouter } from '../modules/incidents/incident.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/incidents', incidentRouter);
apiRouter.use('/alerts', civilianRouter);

export { apiRouter };
