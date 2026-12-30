import { Router } from 'express';
import { adminOnly } from '../../middlewares/adminOnly';
import { PERMISSIONS } from '../module07/auth/permissions';
import { authenticate } from '../module07/middlewares/authentication';
import { authorizePermission } from '../module07/middlewares/authorization';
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

// \\d+ means the ID must be a number.

// Shows one photo or video. It is above the login check, because it uses a temporary link.
incidentRouter.get('/attachments/:fileId(\\d+)', showAttachment);

// Everything below needs a logged-in user (NFR-SEC-01).
incidentRouter.use(authenticate);

// For the people who may report an incident: civilians and administrators.
const canReport = authorizePermission(PERMISSIONS.INCIDENTS_REPORT);
incidentRouter.get('/options', listReportOptions); // Reads the form choices
incidentRouter.post('/', canReport, submitIncident); // Saves a report
incidentRouter.post('/:id(\\d+)/attachments', canReport, uploadAttachment); // Adds a photo or video

// Everything below is only for administrators (BR-02).
incidentRouter.use(adminOnly);

incidentRouter.get('/new', listNewIncidents); // Reads the new reports
incidentRouter.get('/notifications', listNotifications); // Reads the admin's notifications
incidentRouter.get('/:id(\\d+)/attachments', listAttachments); // Lists the files of a report
incidentRouter.post('/:id(\\d+)/viewed', viewReport); // Marks a report as opened
incidentRouter.post('/:id(\\d+)/verify', verifyReport); // Accepts a report
incidentRouter.post('/:id(\\d+)/reject', rejectReport); // Rejects a report
incidentRouter.put('/:id(\\d+)/disaster', changeReportDisaster); // Moves a report to another disaster

incidentRouter.get('/disasters', listDisasterChoices); // Reads the existing disasters
incidentRouter.post('/disasters', submitDisaster); // Creates a disaster without a report
incidentRouter.get('/disaster-records', listDisasters); // Reads all disasters with their details
incidentRouter.get('/disaster-records/:id(\\d+)', showDisaster); // Reads one disaster and its reports
incidentRouter.put('/disaster-records/:id(\\d+)', editDisaster); // Saves changes to a disaster

export { incidentRouter };
