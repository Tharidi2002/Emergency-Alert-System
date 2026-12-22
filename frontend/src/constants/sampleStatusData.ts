import type {
  ActorSession,
  AuthorityAllocationItem,
  DisasterStatusDetail,
  IncidentListItem,
  IncidentProgressDetail,
  ResponderAssignmentItem,
  StatusTypeItem,
} from '../types/status';

export const ROLE_PRESETS: ReadonlyArray<ActorSession> = [
  { userId: 7, role: 'Administrator', displayName: 'System Admin' },
  {
    userId: 19,
    role: 'Government_Officer',
    displayName: 'Colombo DMC Officer',
    authorityTypeId: 3,
  },
  { userId: 42, role: 'Emergency_Team', displayName: 'Nimal Perera (Rescue Unit 4)' },
  { userId: 99, role: 'Civilian', displayName: 'Civilian Viewer' },
];

export interface SampleStatusState {
  statusTypes: StatusTypeItem[];
  disasters: Record<number, DisasterStatusDetail>;
  incidents: Record<number, IncidentProgressDetail>;
  allocations: AuthorityAllocationItem[];
}

export function createInitialSampleState(): SampleStatusState {
  const statusTypes: StatusTypeItem[] = [
    { id: 1, name: 'Reported', scope: 'Administrator', isActive: true },
    { id: 2, name: 'Monitoring', scope: 'Administrator', isActive: true },
    { id: 3, name: 'Closed', scope: 'Administrator', isActive: true },
    { id: 4, name: 'Dispatched', scope: 'Authorities', isActive: true },
    { id: 5, name: 'En Route', scope: 'Team', isActive: true },
    { id: 6, name: 'On Scene', scope: 'Team', isActive: true },
    { id: 7, name: 'In Progress', scope: 'Team', isActive: true },
    { id: 8, name: 'Resolved', scope: 'Team', isActive: true },
  ];

  const disasters: Record<number, DisasterStatusDetail> = {
    10: {
      disasterId: 10,
      disasterName: 'Kelani River Flood',
      description: 'Rising water levels affecting low-lying areas near Colombo.',
      disasterType: 'Flood',
      severityLevel: 'High',
      severityNo: 3,
      severityColor: '#DC2626',
      location: { longitude: 79.8612, latitude: 6.9271 },
      eventCreatedAt: '2026-12-22T04:00:00.000Z',
      directStatusId: 1,
      directStatus: 'Reported',
      displayStatus: 'In Progress',
      statusSource: 'derived',
      eligibleForClosure: false,
      linkedIncidentCount: 2,
      incidents: [
        {
          incidentId: 101,
          name: 'Bridge Approach Submerged',
          status: 'In Progress',
          severityLevel: 'High',
          severityColor: '#DC2626',
          recordedAt: '2026-12-22T04:30:00.000Z',
        },
        {
          incidentId: 102,
          name: 'Drainage Channel Cleared',
          status: 'Resolved',
          severityLevel: 'Low',
          severityColor: '#16A34A',
          recordedAt: '2026-12-22T04:15:00.000Z',
        },
      ],
      history: [
        {
          historyId: 1,
          statusName: 'Reported',
          statusScope: 'Administrator',
          previousStatus: null,
          effectedAt: '2026-12-22T04:00:00.000Z',
          changedByUserId: 7,
          changedByName: 'System Admin',
        },
      ],
    },
    11: {
      disasterId: 11,
      disasterName: 'Western Coast Storm Watch',
      description: 'High winds reported; no field incidents attached yet.',
      disasterType: 'Storm',
      severityLevel: 'Medium',
      severityNo: 2,
      severityColor: '#D97706',
      location: { longitude: 79.8478, latitude: 6.9319 },
      eventCreatedAt: '2026-12-22T03:00:00.000Z',
      directStatusId: 2,
      directStatus: 'Monitoring',
      displayStatus: 'Monitoring',
      statusSource: 'direct',
      eligibleForClosure: false,
      linkedIncidentCount: 0,
      incidents: [],
      history: [
        {
          historyId: 2,
          statusName: 'Monitoring',
          statusScope: 'Administrator',
          previousStatus: null,
          effectedAt: '2026-12-22T03:00:00.000Z',
          changedByUserId: 7,
          changedByName: 'System Admin',
        },
      ],
    },
    12: {
      disasterId: 12,
      disasterName: 'Kandy Hillside Landslide',
      description: 'All reported road obstructions have been cleared.',
      disasterType: 'Landslide',
      severityLevel: 'High',
      severityNo: 3,
      severityColor: '#DC2626',
      location: { longitude: 80.6337, latitude: 7.2906 },
      eventCreatedAt: '2026-12-21T10:00:00.000Z',
      directStatusId: 1,
      directStatus: 'Reported',
      displayStatus: 'Eligible for Closure',
      statusSource: 'derived',
      eligibleForClosure: true,
      linkedIncidentCount: 1,
      incidents: [
        {
          incidentId: 103,
          name: 'Main Road Debris Removed',
          status: 'Resolved',
          severityLevel: 'Medium',
          severityColor: '#D97706',
          recordedAt: '2026-12-21T12:00:00.000Z',
        },
      ],
      history: [
        {
          historyId: 3,
          statusName: 'Reported',
          statusScope: 'Administrator',
          previousStatus: null,
          effectedAt: '2026-12-21T10:00:00.000Z',
          changedByUserId: 7,
          changedByName: 'System Admin',
        },
      ],
    },
  };

  const incidents: Record<number, IncidentProgressDetail> = {
    101: {
      incidentId: 101,
      name: 'Bridge Approach Submerged',
      description: 'Water level rising near main road; evacuation boat requested.',
      disasterType: 'Flood',
      severityLevel: 'High',
      severityNo: 3,
      severityColor: '#DC2626',
      currentStatusId: 7,
      currentStatus: 'In Progress',
      location: { longitude: 79.8612, latitude: 6.9271 },
      recordedAt: '2026-12-22T04:30:00.000Z',
      viewedAt: '2026-12-22T04:34:00.000Z',
      linkedDisaster: { disasterId: 10, disasterName: 'Kelani River Flood' },
      allocations: [
        {
          teamAllocationId: 5,
          allocationId: 2,
          allocationStatus: 'Active',
          allocatedToUserId: 42,
          responderName: 'Nimal Perera (Rescue Unit 4)',
          currentTeamStatusId: 6,
          currentTeamStatus: 'On Scene',
          addedAt: '2026-12-22T04:40:00.000Z',
        },
      ],
      history: [
        {
          historyId: 1,
          statusName: 'Reported',
          statusScope: 'Administrator',
          previousStatus: null,
          effectedAt: '2026-12-22T04:30:00.000Z',
          changedByUserId: 7,
          changedByName: 'System Admin',
        },
        {
          historyId: 2,
          statusName: 'Dispatched',
          statusScope: 'Authorities',
          previousStatus: 'Reported',
          effectedAt: '2026-12-22T04:40:00.000Z',
          changedByUserId: 19,
          changedByName: 'Colombo DMC Officer',
        },
        {
          historyId: 3,
          statusName: 'In Progress',
          statusScope: 'Team',
          previousStatus: 'Dispatched',
          effectedAt: '2026-12-22T04:50:00.000Z',
          changedByUserId: 42,
          changedByName: 'Nimal Perera (Rescue Unit 4)',
        },
      ],
      teamHistory: [
        {
          historyId: 10,
          teamAllocationId: 5,
          statusName: 'Dispatched',
          previousStatus: null,
          changedByUserId: 19,
          changedByName: 'Colombo DMC Officer',
          changedAt: '2026-12-22T04:40:00.000Z',
          notes: 'Rescue Unit 4 assigned with inflatable boat.',
        },
        {
          historyId: 11,
          teamAllocationId: 5,
          statusName: 'On Scene',
          previousStatus: 'Dispatched',
          changedByUserId: 42,
          changedByName: 'Nimal Perera (Rescue Unit 4)',
          changedAt: '2026-12-22T04:50:00.000Z',
          notes: 'Arrived at north bridge approach; evacuating 6 households.',
        },
      ],
    },
    102: {
      incidentId: 102,
      name: 'Drainage Channel Cleared',
      description: 'Blocked canal outlet cleared by municipal pump crew.',
      disasterType: 'Flood',
      severityLevel: 'Low',
      severityNo: 1,
      severityColor: '#16A34A',
      currentStatusId: 8,
      currentStatus: 'Resolved',
      location: { longitude: 79.872, latitude: 6.921 },
      recordedAt: '2026-12-22T04:15:00.000Z',
      viewedAt: '2026-12-22T04:18:00.000Z',
      linkedDisaster: { disasterId: 10, disasterName: 'Kelani River Flood' },
      allocations: [],
      history: [
        {
          historyId: 4,
          statusName: 'Reported',
          statusScope: 'Administrator',
          previousStatus: null,
          effectedAt: '2026-12-22T04:15:00.000Z',
          changedByUserId: 7,
          changedByName: 'System Admin',
        },
        {
          historyId: 5,
          statusName: 'Resolved',
          statusScope: 'Team',
          previousStatus: 'Reported',
          effectedAt: '2026-12-22T05:10:00.000Z',
          changedByUserId: 42,
          changedByName: 'Nimal Perera (Rescue Unit 4)',
        },
      ],
      teamHistory: [],
    },
    103: {
      incidentId: 103,
      name: 'Main Road Debris Removed',
      description: 'Fallen boulders cleared and both lanes reopened.',
      disasterType: 'Landslide',
      severityLevel: 'Medium',
      severityNo: 2,
      severityColor: '#D97706',
      currentStatusId: 8,
      currentStatus: 'Resolved',
      location: { longitude: 80.6337, latitude: 7.2906 },
      recordedAt: '2026-12-21T12:00:00.000Z',
      viewedAt: '2026-12-21T12:05:00.000Z',
      linkedDisaster: { disasterId: 12, disasterName: 'Kandy Hillside Landslide' },
      allocations: [],
      history: [
        {
          historyId: 6,
          statusName: 'Reported',
          statusScope: 'Administrator',
          previousStatus: null,
          effectedAt: '2026-12-21T12:00:00.000Z',
          changedByUserId: 7,
          changedByName: 'System Admin',
        },
        {
          historyId: 7,
          statusName: 'Resolved',
          statusScope: 'Team',
          previousStatus: 'Reported',
          effectedAt: '2026-12-21T15:30:00.000Z',
          changedByUserId: 42,
          changedByName: 'Nimal Perera (Rescue Unit 4)',
        },
      ],
      teamHistory: [],
    },
  };

  const allocations: AuthorityAllocationItem[] = [
    {
      allocationId: 2,
      incidentId: 101,
      incidentName: 'Bridge Approach Submerged',
      disasterType: 'Flood',
      severityLevel: 'High',
      severityColor: '#DC2626',
      incidentStatus: 'In Progress',
      authorityUserId: 19,
      authorityOfficerName: 'Colombo DMC Officer',
      allocationStatus: 'Active',
      addedAt: '2026-12-22T04:40:00.000Z',
      teams: [
        {
          teamAllocationId: 5,
          allocatedToUserId: 42,
          responderName: 'Nimal Perera (Rescue Unit 4)',
          currentTeamStatusId: 6,
          currentTeamStatus: 'On Scene',
          addedAt: '2026-12-22T04:40:00.000Z',
        },
      ],
    },
  ];

  return { statusTypes, disasters, incidents, allocations };
}

const CLOSED_NAMES = new Set(['closed', 'resolved', 'completed', 'cancelled', 'rejected']);

export function computeSampleDerivedStatus(
  directStatus: string | null,
  incidentStatuses: string[],
): { displayStatus: string; statusSource: 'derived' | 'direct'; eligibleForClosure: boolean } {
  if (incidentStatuses.length === 0) {
    return {
      displayStatus: directStatus ?? 'Unassigned',
      statusSource: 'direct',
      eligibleForClosure: false,
    };
  }
  const active = incidentStatuses.filter((name) => !CLOSED_NAMES.has(name.trim().toLowerCase()));
  if (active.length === 0) {
    return {
      displayStatus: 'Eligible for Closure',
      statusSource: 'derived',
      eligibleForClosure: true,
    };
  }
  return {
    displayStatus: active[0],
    statusSource: 'derived',
    eligibleForClosure: false,
  };
}

export function extractSampleIncidentList(state: SampleStatusState): IncidentListItem[] {
  return Object.values(state.incidents).map((item) => ({
    incidentId: item.incidentId,
    name: item.name,
    description: item.description,
    disasterType: item.disasterType,
    severityLevel: item.severityLevel,
    severityNo: item.severityNo,
    severityColor: item.severityColor,
    currentStatusId: item.currentStatusId,
    currentStatus: item.currentStatus,
    location: item.location,
    recordedAt: item.recordedAt,
    linkedDisaster: item.linkedDisaster,
  }));
}

export function extractSampleResponderAssignments(
  state: SampleStatusState,
  userId: number,
): ResponderAssignmentItem[] {
  const results: ResponderAssignmentItem[] = [];
  for (const incident of Object.values(state.incidents)) {
    for (const allocation of incident.allocations) {
      if (allocation.allocatedToUserId === userId) {
        results.push({
          teamAllocationId: allocation.teamAllocationId,
          allocationId: allocation.allocationId,
          incidentId: incident.incidentId,
          incidentName: incident.name,
          description: incident.description,
          disasterType: incident.disasterType,
          severityLevel: incident.severityLevel,
          severityNo: incident.severityNo,
          severityColor: incident.severityColor,
          allocationStatus: allocation.allocationStatus,
          currentTeamStatusId: allocation.currentTeamStatusId,
          currentTeamStatus: allocation.currentTeamStatus,
          incidentStatusId: incident.currentStatusId,
          incidentStatus: incident.currentStatus,
          location: incident.location,
          recordedAt: incident.recordedAt,
          assignedAt: allocation.addedAt,
        });
      }
    }
  }
  return results;
}
