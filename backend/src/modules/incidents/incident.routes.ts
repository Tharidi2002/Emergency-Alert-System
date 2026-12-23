import { Router } from 'express';
import { listNewIncidents, listReportOptions, submitIncident } from './incident.controller';

const incidentRouter = Router();

incidentRouter.get('/options', listReportOptions); // Reads the form choices
incidentRouter.get('/new', listNewIncidents); // Reads the new reports for the admin
incidentRouter.post('/', submitIncident); // Saves a report

export { incidentRouter };
