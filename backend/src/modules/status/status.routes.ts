import { Router } from 'express';
import { attachActorContext, requireRoles } from '../../middlewares/roleContext';
import {
  getAuthorityAllocations,
  getDisasterStatusDetail,
  getDisasterStatuses,
  getIncidentList,
  getIncidentProgress,
  getResponderAssignments,
  getStatusStream,
  getStatusTypes,
  patchAllocationStatus,
  patchDisasterStatus,
  patchIncidentStatus,
  patchStatusTypeState,
  patchTeamAllocationStatus,
  postStatusType,
} from './status.controller';

const statusRouter = Router();

statusRouter.use(attachActorContext);

// Real-time SSE stream for live status sync across open screens
statusRouter.get('/stream', getStatusStream);

// FR-SM-01: Predefined status catalog
statusRouter.get('/types', getStatusTypes);
statusRouter.post('/types', requireRoles('Administrator'), postStatusType);
statusRouter.patch('/types/:statusId', requireRoles('Administrator'), patchStatusTypeState);

// FR-SM-06, FR-SM-07, US-SM-004: Disasters, derived status & direct admin update/closure
statusRouter.get('/disasters', getDisasterStatuses);
statusRouter.get('/disasters/:disasterId', getDisasterStatusDetail);
statusRouter.patch(
  '/disasters/:disasterId/status',
  requireRoles('Administrator'),
  patchDisasterStatus,
);

// FR-SM-03, FR-SM-04, FR-SM-05, US-SM-002: Browsable incidents, progress timeline & operational updates
statusRouter.get('/incidents', getIncidentList);
statusRouter.get('/incidents/:incidentId', getIncidentProgress);
statusRouter.patch(
  '/incidents/:incidentId/status',
  requireRoles('Emergency_Team', 'Administrator'),
  patchIncidentStatus,
);

// US-SM-001: Responder assigned work
statusRouter.get('/responders/:userId/assignments', getResponderAssignments);

// FR-SM-02, US-SM-003: Officer allocation & team dispatch status management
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
