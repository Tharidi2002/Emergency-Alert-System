import { Router } from 'express';
import { listReportOptions, submitIncident } from './incident.controller';

const incidentRouter = Router();

incidentRouter.get('/options', listReportOptions); // Reads the form choices
incidentRouter.post('/', submitIncident); // Saves a report

export { incidentRouter };
