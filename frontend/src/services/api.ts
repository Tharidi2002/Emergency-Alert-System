import axios from 'axios';
import type {
  ActorSession,
  AllocationStatusValue,
  AuthorityAllocationsResponse,
  DisasterStatusDetail,
  DisasterStatusesResponse,
  IncidentListResponse,
  IncidentProgressDetail,
  ResponderAssignmentsResponse,
  StatusScope,
  StatusTypeItem,
  StatusTypesResponse,
  StatusUpdateResult,
} from '../types/status';

export interface HealthResponse {
  status: 'ok' | 'degraded';
  api: 'ok';
  database: 'ok' | 'unavailable';
}

export const apiClient = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
});

function buildActorHeaders(actor?: ActorSession): Record<string, string> | undefined {
  if (!actor) {
    return undefined;
  }
  const headers: Record<string, string> = {
    'x-user-id': String(actor.userId),
    'x-user-role': actor.role,
  };
  if (actor.authorityTypeId !== undefined) {
    headers['x-authority-type-id'] = String(actor.authorityTypeId);
  }
  return headers;
}

export async function getHealth(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>('/health');
  return response.data;
}

export async function getStatusTypes(
  scope?: StatusScope,
  includeInactive = false,
): Promise<StatusTypesResponse> {
  const params: Record<string, string> = {};
  if (scope) {
    params.scope = scope;
  }
  if (includeInactive) {
    params.includeInactive = 'true';
  }
  const response = await apiClient.get<StatusTypesResponse>('/status/types', {
    params: Object.keys(params).length > 0 ? params : undefined,
  });
  return response.data;
}

export async function createStatusType(
  input: { name: string; scope: StatusScope; isActive?: boolean },
  actor: ActorSession,
): Promise<StatusTypeItem> {
  const response = await apiClient.post<StatusTypeItem>('/status/types', input, {
    headers: buildActorHeaders(actor),
  });
  return response.data;
}

export async function updateStatusTypeState(
  statusId: number,
  isActive: boolean,
  actor: ActorSession,
): Promise<StatusTypeItem> {
  const response = await apiClient.patch<StatusTypeItem>(
    `/status/types/${statusId}`,
    { isActive },
    { headers: buildActorHeaders(actor) },
  );
  return response.data;
}

export async function getDisasterStatuses(filters?: {
  search?: string;
  severity?: string;
  statusSource?: 'derived' | 'direct';
}): Promise<DisasterStatusesResponse> {
  const response = await apiClient.get<DisasterStatusesResponse>('/status/disasters', {
    params: filters,
  });
  return response.data;
}

export async function getDisasterStatusById(disasterId: number): Promise<DisasterStatusDetail> {
  const response = await apiClient.get<DisasterStatusDetail>(`/status/disasters/${disasterId}`);
  return response.data;
}

export async function updateDisasterStatus(
  disasterId: number,
  statusId: number,
  actor: ActorSession,
): Promise<StatusUpdateResult> {
  const response = await apiClient.patch<StatusUpdateResult>(
    `/status/disasters/${disasterId}/status`,
    { statusId },
    { headers: buildActorHeaders(actor) },
  );
  return response.data;
}

export async function getIncidents(filters?: {
  search?: string;
  severity?: string;
  recordedBy?: number;
}): Promise<IncidentListResponse> {
  const response = await apiClient.get<IncidentListResponse>('/status/incidents', {
    params: filters,
  });
  return response.data;
}

export async function getIncidentProgress(
  incidentId: number,
  actor?: ActorSession,
): Promise<IncidentProgressDetail> {
  const response = await apiClient.get<IncidentProgressDetail>(`/status/incidents/${incidentId}`, {
    headers: buildActorHeaders(actor),
  });
  return response.data;
}

export async function updateIncidentStatus(
  incidentId: number,
  input: { statusId: number; notes?: string },
  actor: ActorSession,
): Promise<StatusUpdateResult> {
  const response = await apiClient.patch<StatusUpdateResult>(
    `/status/incidents/${incidentId}/status`,
    input,
    { headers: buildActorHeaders(actor) },
  );
  return response.data;
}

export async function getResponderAssignments(
  userId: number,
  actor?: ActorSession,
): Promise<ResponderAssignmentsResponse> {
  const response = await apiClient.get<ResponderAssignmentsResponse>(
    `/status/responders/${userId}/assignments`,
    { headers: buildActorHeaders(actor) },
  );
  return response.data;
}

export async function getAuthorityAllocations(
  actor: ActorSession,
): Promise<AuthorityAllocationsResponse> {
  const response = await apiClient.get<AuthorityAllocationsResponse>('/status/allocations', {
    headers: buildActorHeaders(actor),
  });
  return response.data;
}

export async function updateAllocationStatus(
  allocationId: number,
  allocationStatus: AllocationStatusValue,
  actor: ActorSession,
): Promise<StatusUpdateResult> {
  const response = await apiClient.patch<StatusUpdateResult>(
    `/status/allocations/${allocationId}/status`,
    { allocationStatus },
    { headers: buildActorHeaders(actor) },
  );
  return response.data;
}

export async function updateTeamAllocationStatus(
  teamAllocationId: number,
  input: { statusId: number; notes?: string },
  actor: ActorSession,
): Promise<StatusUpdateResult> {
  const response = await apiClient.patch<StatusUpdateResult>(
    `/status/team-allocations/${teamAllocationId}/status`,
    input,
    { headers: buildActorHeaders(actor) },
  );
  return response.data;
}
