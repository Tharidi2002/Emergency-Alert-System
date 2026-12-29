import { Router } from 'express';
import {
  changeReportDisaster,
  editDisaster,
  listAttachments,
  listDisasterChoices,
  listDisasters,
  listNewIncidents,
  listNotifications,
  listReportOptions,
  rejectReport,
  showAttachment,
  showDisaster,
  submitDisaster,
  submitIncident,
  uploadAttachment,
  verifyReport,
  viewReport,
} from './incident.controller';

const incidentRouter = Router();

incidentRouter.get('/options', listReportOptions); // Reads the form choices
incidentRouter.get('/new', listNewIncidents); // Reads the new reports for the admin
incidentRouter.get('/notifications', listNotifications); // Reads the admin's notifications
incidentRouter.get('/disasters', listDisasterChoices); // Reads the existing disasters
incidentRouter.post('/disasters', submitDisaster); // Creates a disaster without a report
incidentRouter.post('/', submitIncident); // Saves a report
incidentRouter.get('/disaster-records', listDisasters); // Reads all disasters with their details

// \\d+ means the ID must be a number.
incidentRouter.get('/disaster-records/:id(\\d+)', showDisaster); // Reads one disaster and its reports
incidentRouter.put('/disaster-records/:id(\\d+)', editDisaster); // Saves changes to a disaster
incidentRouter.put('/:id(\\d+)/disaster', changeReportDisaster); // Moves a report to another disaster
incidentRouter.post('/:id(\\d+)/viewed', viewReport); // Marks a report as opened
incidentRouter.post('/:id(\\d+)/verify', verifyReport); // Accepts a report
incidentRouter.post('/:id(\\d+)/reject', rejectReport); // Rejects a report
incidentRouter.post('/:id(\\d+)/attachments', uploadAttachment); // Adds a photo or video
incidentRouter.get('/:id(\\d+)/attachments', listAttachments); // Lists the files of a report
incidentRouter.get('/attachments/:fileId(\\d+)', showAttachment); // Shows one file

export { incidentRouter };
