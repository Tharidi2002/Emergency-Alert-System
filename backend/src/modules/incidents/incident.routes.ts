import { Router } from 'express';
import { submitIncident } from './incident.controller';

const incidentRouter = Router();

incidentRouter.post('/', submitIncident);

export { incidentRouter };
