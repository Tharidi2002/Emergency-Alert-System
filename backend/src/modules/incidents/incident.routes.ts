import { Router } from 'express';
import {
  listDisasterChoices,
  listNewIncidents,
  listReportOptions,
  rejectReport,
  submitIncident,
  uploadAttachment,
  verifyReport,
} from './incident.controller';

const incidentRouter = Router();

incidentRouter.get('/options', listReportOptions); // Reads the form choices
incidentRouter.get('/new', listNewIncidents); // Reads the new reports for the admin
incidentRouter.get('/disasters', listDisasterChoices); // Reads the existing disasters
incidentRouter.post('/', submitIncident); // Saves a report

// \\d+ means the ID must be a number.
incidentRouter.post('/:id(\\d+)/verify', verifyReport); // Accepts a report
incidentRouter.post('/:id(\\d+)/reject', rejectReport); // Rejects a report
incidentRouter.post('/:id(\\d+)/attachments', uploadAttachment); // Adds a photo or video

export { incidentRouter };
