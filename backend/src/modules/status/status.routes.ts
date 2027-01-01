import { Router } from 'express';
import { attachActorContext, requireRoles } from '../../middlewares/roleContext';
import {
  getAuthorityAllocations,
  getDisasterStatusDetail,
  getDisasterStatuses,
  getIncidentList,
  getIncidentProgress,
  getResponderAssignments,
  authenticateStatusStream,
  getStatusStream,
  postStatusStreamTicket,
  getStatusTypes,
  patchAllocationStatus,
  patchDisasterStatus,
  patchIncidentStatus,
  patchStatusTypeState,
  patchTeamAllocationStatus,
  postStatusType,
} from './status.controller';

const statusRouter = Router();

// Real-time SSE stream (authenticates via single-use ticket or Bearer token)
statusRouter.get('/stream', authenticateStatusStream, getStatusStream);

statusRouter.use(attachActorContext);

// Issue a short-lived single-use ticket for browser EventSource connections
statusRouter.post('/stream-ticket', postStatusStreamTicket);

//  Predefined status catalog
statusRouter.get('/types', getStatusTypes);
statusRouter.post('/types', requireRoles('Administrator'), postStatusType);
statusRouter.patch('/types/:statusId', requireRoles('Administrator'), patchStatusTypeState);

//  Disasters, derived status & direct admin update/closure
statusRouter.get('/disasters', getDisasterStatuses);
statusRouter.get('/disasters/:disasterId', getDisasterStatusDetail);
statusRouter.patch(
  '/disasters/:disasterId/status',
  requireRoles('Administrator'),
  patchDisasterStatus,
);

//  Browsable incidents, progress timeline & operational updates
statusRouter.get('/incidents', getIncidentList);
statusRouter.get('/incidents/:incidentId', getIncidentProgress);
statusRouter.patch(
  '/incidents/:incidentId/status',
  requireRoles('Emergency_Team', 'Administrator'),
  patchIncidentStatus,
);

//  Responder assigned work
statusRouter.get(
  '/responders/:userId/assignments',
  requireRoles('Emergency_Team', 'Government_Officer', 'Administrator'),
  getResponderAssignments,
);

//  Officer allocation & team dispatch status management
statusRouter.get(
  '/allocations',
  requireRoles('Government_Officer', 'Administrator'),
  getAuthorityAllocations,
);
statusRouter.patch(
  '/allocations/:allocationId/status',
  requireRoles('Government_Officer', 'Administrator'),
  patchAllocationStatus,
);
statusRouter.patch(
  '/team-allocations/:teamAllocationId/status',
  requireRoles('Government_Officer', 'Emergency_Team', 'Administrator'),
  patchTeamAllocationStatus,
);

export { statusRouter };
