import { Router } from 'express';
import {
  listAttachments,
  listDisasterChoices,
  listNewIncidents,
  listReportOptions,
  rejectReport,
  showAttachment,
  submitDisaster,
  submitIncident,
  uploadAttachment,
  verifyReport,
} from './incident.controller';

const incidentRouter = Router();

incidentRouter.get('/options', listReportOptions); // Reads the form choices
incidentRouter.get('/new', listNewIncidents); // Reads the new reports for the admin
incidentRouter.get('/disasters', listDisasterChoices); // Reads the existing disasters
incidentRouter.post('/disasters', submitDisaster); // Creates a disaster without a report
incidentRouter.post('/', submitIncident); // Saves a report

// \\d+ means the ID must be a number.
incidentRouter.post('/:id(\\d+)/verify', verifyReport); // Accepts a report
incidentRouter.post('/:id(\\d+)/reject', rejectReport); // Rejects a report
incidentRouter.post('/:id(\\d+)/attachments', uploadAttachment); // Adds a photo or video
incidentRouter.get('/:id(\\d+)/attachments', listAttachments); // Lists the files of a report
incidentRouter.get('/attachments/:fileId(\\d+)', showAttachment); // Shows one file

export { incidentRouter };
