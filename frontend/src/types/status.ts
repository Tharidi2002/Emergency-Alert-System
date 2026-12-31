export type StatusScope = 'Administrator' | 'Authorities' | 'Team';

export type UserRole = 'Administrator' | 'Civilian' | 'Government_Officer' | 'Emergency_Team';

export type AllocationStatusValue = 'Assigned' | 'Accepted' | 'Active' | 'Released' | 'Cancelled';

export interface ActorSession {
  userId: number;
  role: UserRole;
  displayName: string;
  authorityTypeId?: number;
}

export interface StatusTypeItem {
  id: number;
  name: string;
  scope: StatusScope;
  isActive: boolean;
}

export interface StatusTypesResponse {
  count: number;
  items: StatusTypeItem[];
}

export interface Coordinates {
  longitude: number;
  latitude: number;
}

export interface DisasterIncidentSummary {
  incidentId: number;
  name: string;
  status: string;
  severityLevel: string;
  severityColor: string | null;
  recordedAt: string;
}

export interface DisasterHistoryItem {
  historyId: number;
  statusName: string;
  statusScope: StatusScope;
  previousStatus: string | null;
  effectedAt: string;
  changedByUserId: number | null;
  changedByName: string | null;
}

export interface DisasterStatusOverview {
  disasterId: number;
  disasterName: string;
  description: string | null;
  disasterType: string;
  severityLevel: string;
  severityNo: number;
  severityColor: string | null;
  location: Coordinates | null;
  eventCreatedAt: string;
  directStatusId: number | null;
  directStatus: string | null;
  displayStatus: string;
  statusSource: 'derived' | 'direct';
  eligibleForClosure: boolean;
  linkedIncidentCount: number;
}

export interface DisasterStatusesResponse {
  count: number;
  items: DisasterStatusOverview[];
}

export interface DisasterStatusDetail extends DisasterStatusOverview {
  incidents: DisasterIncidentSummary[];
  history: DisasterHistoryItem[];
}

export interface IncidentListItem {
  incidentId: number;
  name: string;
  description: string | null;
  disasterType: string;
  severityLevel: string;
  severityNo: number;
  severityColor: string | null;
  currentStatusId: number;
  currentStatus: string;
  location: Coordinates | null;
  recordedAt: string;
  linkedDisaster: {
    disasterId: number;
    disasterName: string;
  } | null;
}

export interface IncidentListResponse {
  count: number;
  items: IncidentListItem[];
}

export interface IncidentHistoryItem {
  historyId: number;
  statusName: string;
  statusScope: StatusScope;
  previousStatus: string | null;
  effectedAt: string;
  changedByUserId: number | null;
  changedByName: string | null;
}

export interface TeamStatusHistoryItem {
  historyId: number;
  teamAllocationId: number;
  statusName: string;
  previousStatus: string | null;
  changedByUserId: number | null;
  changedByName: string | null;
  changedAt: string;
  notes: string | null;
}

export interface IncidentAllocationItem {
  teamAllocationId: number;
  allocationId: number;
  allocationStatus: AllocationStatusValue;
  allocatedToUserId: number | null;
  responderName: string | null;
  currentTeamStatusId: number;
  currentTeamStatus: string;
  addedAt: string;
}

export interface IncidentProgressDetail {
  incidentId: number;
  name: string;
  description: string | null;
  disasterType: string;
  severityLevel: string;
  severityNo: number;
  severityColor: string | null;
  currentStatusId: number;
  currentStatus: string;
  location: Coordinates | null;
  recordedAt: string;
  viewedAt: string | null;
  linkedDisaster: {
    disasterId: number;
    disasterName: string;
  } | null;
  allocations: IncidentAllocationItem[];
  history: IncidentHistoryItem[];
  teamHistory: TeamStatusHistoryItem[];
  // Returned only to the reporting civilian. No storage identifiers or URLs.
  attachments?: Array<{
    name: string;
    type: 'Image' | 'Video' | 'Other';
    format: string | null;
    status: 'Pending' | 'Uploaded' | 'Failed';
  }>;
}

export interface ResponderAssignmentItem {
  teamAllocationId: number;
  allocationId: number;
  incidentId: number;
  incidentName: string;
  description: string | null;
  disasterType: string;
  severityLevel: string;
  severityNo: number;
  severityColor: string | null;
  allocationStatus: AllocationStatusValue;
  currentTeamStatusId: number;
  currentTeamStatus: string;
  incidentStatusId: number;
  incidentStatus: string;
  location: Coordinates | null;
  recordedAt: string;
  assignedAt: string;
}

export interface ResponderAssignmentsResponse {
  count: number;
  items: ResponderAssignmentItem[];
}

export interface AuthorityAllocationItem {
  allocationId: number;
  incidentId: number;
  incidentName: string;
  disasterType: string;
  severityLevel: string;
  severityColor: string | null;
  incidentStatus: string;
  authorityUserId: number;
  authorityOfficerName: string | null;
  allocationStatus: AllocationStatusValue;
  addedAt: string;
  teams: Array<{
    teamAllocationId: number;
    allocatedToUserId: number;
    responderName: string | null;
    currentTeamStatusId: number;
    currentTeamStatus: string;
    addedAt: string;
  }>;
}

export interface AuthorityAllocationsResponse {
  count: number;
  items: AuthorityAllocationItem[];
}

export interface StatusUpdateResult {
  entityType: 'disaster' | 'incident' | 'allocation' | 'team_allocation';
  entityId: number;
  previousStatus: string | null;
  newStatus: string;
  changedByUserId: number;
  changedAt: string;
  notes?: string | null;
  derivedDisasterStatus?: {
    disasterId: number;
    displayStatus: string;
    statusSource: 'derived' | 'direct';
    eligibleForClosure: boolean;
  } | null;
}
