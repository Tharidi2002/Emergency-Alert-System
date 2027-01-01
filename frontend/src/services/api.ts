import { apiClient, getHealth, type HealthResponse } from '../module07/services/api';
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

export { apiClient, getHealth, type HealthResponse };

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
  _actor?: ActorSession,
): Promise<StatusTypeItem> {
  void _actor;
  const response = await apiClient.post<StatusTypeItem>('/status/types', input);
  return response.data;
}

export async function updateStatusTypeState(
  statusId: number,
  isActive: boolean,
  _actor?: ActorSession,
): Promise<StatusTypeItem> {
  void _actor;
  const response = await apiClient.patch<StatusTypeItem>(`/status/types/${statusId}`, {
    isActive,
  });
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
  _actor?: ActorSession,
): Promise<StatusUpdateResult> {
  void _actor;
  const response = await apiClient.patch<StatusUpdateResult>(
    `/status/disasters/${disasterId}/status`,
    { statusId },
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
  _actor?: ActorSession,
): Promise<IncidentProgressDetail> {
  void _actor;
  const response = await apiClient.get<IncidentProgressDetail>(`/status/incidents/${incidentId}`);
  return response.data;
}

export async function updateIncidentStatus(
  incidentId: number,
  input: { statusId: number; notes?: string },
  _actor?: ActorSession,
): Promise<StatusUpdateResult> {
  void _actor;
  const response = await apiClient.patch<StatusUpdateResult>(
    `/status/incidents/${incidentId}/status`,
    input,
  );
  return response.data;
}

export async function getResponderAssignments(
  userId: number,
  _actor?: ActorSession,
): Promise<ResponderAssignmentsResponse> {
  void _actor;
  const response = await apiClient.get<ResponderAssignmentsResponse>(
    `/status/responders/${userId}/assignments`,
  );
  return response.data;
}

export async function getAuthorityAllocations(
  _actor?: ActorSession,
): Promise<AuthorityAllocationsResponse> {
  void _actor;
  const response = await apiClient.get<AuthorityAllocationsResponse>('/status/allocations');
  return response.data;
}

export async function updateAllocationStatus(
  allocationId: number,
  allocationStatus: AllocationStatusValue,
  _actor?: ActorSession,
): Promise<StatusUpdateResult> {
  void _actor;
  const response = await apiClient.patch<StatusUpdateResult>(
    `/status/allocations/${allocationId}/status`,
    { allocationStatus },
  );
  return response.data;
}

export async function updateTeamAllocationStatus(
  teamAllocationId: number,
  input: { statusId: number; notes?: string },
  _actor?: ActorSession,
): Promise<StatusUpdateResult> {
  void _actor;
  const response = await apiClient.patch<StatusUpdateResult>(
    `/status/team-allocations/${teamAllocationId}/status`,
    input,
  );
  return response.data;
}

export async function requestStatusStreamTicket(): Promise<{
  ticket: string;
  expiresInSeconds: number;
}> {
  const response = await apiClient.post<{ ticket: string; expiresInSeconds: number }>(
    '/status/stream-ticket',
  );
  return response.data;
}
