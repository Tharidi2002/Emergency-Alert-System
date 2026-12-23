import { Router } from 'express';
import {
  listDisasterChoices,
  listNewIncidents,
  listReportOptions,
  submitIncident,
} from './incident.controller';

const incidentRouter = Router();

incidentRouter.get('/options', listReportOptions); // Reads the form choices
incidentRouter.get('/new', listNewIncidents); // Reads the new reports for the admin
incidentRouter.get('/disasters', listDisasterChoices); // Reads the existing disasters
incidentRouter.post('/', submitIncident); // Saves a report

export { incidentRouter };
