import axios from 'axios';
import type {
  DisasterStatusDetail,
  DisasterStatusesResponse,
  IncidentProgressDetail,
  ResponderAssignmentsResponse,
  StatusScope,
  StatusTypesResponse,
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

export async function getHealth(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>('/health');
  return response.data;
}

export async function getStatusTypes(scope?: StatusScope): Promise<StatusTypesResponse> {
  const response = await apiClient.get<StatusTypesResponse>('/status/types', {
    params: scope ? { scope } : undefined,
  });
  return response.data;
}

export async function getDisasterStatuses(): Promise<DisasterStatusesResponse> {
  const response = await apiClient.get<DisasterStatusesResponse>('/status/disasters');
  return response.data;
}

export async function getDisasterStatusById(disasterId: number): Promise<DisasterStatusDetail> {
  const response = await apiClient.get<DisasterStatusDetail>(`/status/disasters/${disasterId}`);
  return response.data;
}

export async function getIncidentProgress(incidentId: number): Promise<IncidentProgressDetail> {
  const response = await apiClient.get<IncidentProgressDetail>(`/status/incidents/${incidentId}`);
  return response.data;
}

export async function getResponderAssignments(
  userId: number,
): Promise<ResponderAssignmentsResponse> {
  const response = await apiClient.get<ResponderAssignmentsResponse>(
    `/status/responders/${userId}/assignments`,
  );
  return response.data;
}