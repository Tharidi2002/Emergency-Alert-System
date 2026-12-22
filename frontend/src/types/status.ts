export type StatusScope = 'Administrator' | 'Authorities' | 'Team';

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
}

export interface IncidentHistoryItem {
  historyId: number;
  statusName: string;
  statusScope: StatusScope;
  previousStatus: string | null;
  effectedAt: string;
  changedByUserId: number;
  changedByName: string | null;
}

export interface IncidentAllocationItem {
  teamAllocationId: number;
  allocationId: number;
  allocationStatus: string;
  allocatedToUserId: number;
  responderName: string | null;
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
  allocationStatus: string;
  currentTeamStatus: string;
  incidentStatus: string;
  location: Coordinates | null;
  recordedAt: string;
  assignedAt: string;
}

export interface ResponderAssignmentsResponse {
  count: number;
  items: ResponderAssignmentItem[];
}