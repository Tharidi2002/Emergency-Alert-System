import { Router } from 'express';
import {
  getDisasterStatusDetail,
  getDisasterStatuses,
  getIncidentProgress,
  getResponderAssignments,
  getStatusTypes,
} from './status.controller';

const statusRouter = Router();

statusRouter.get('/types', getStatusTypes);
statusRouter.get('/disasters', getDisasterStatuses);
statusRouter.get('/disasters/:disasterId', getDisasterStatusDetail);
statusRouter.get('/incidents/:incidentId', getIncidentProgress);
statusRouter.get('/responders/:userId/assignments', getResponderAssignments);

export { statusRouter };