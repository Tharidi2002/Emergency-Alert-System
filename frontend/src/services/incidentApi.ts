// Requests to the backend for incident reports.

import { apiClient } from './api';

export interface Option {
  id: number;
  name: string;
}

export interface DisasterTypeOption extends Option {
  severities: Option[];
}

// Gets the disaster types and severity levels for the form.
export async function getReportOptions(): Promise<DisasterTypeOption[]> {
  const response = await apiClient.get<DisasterTypeOption[]>('/incidents/options');
  return response.data;
}

export interface IncidentReport {
  name: string;
  description: string;
  latitude: number;
  longitude: number;
  disasterTypeId: number | null;
  severityLevelId: number | null;
}

// Sends the report to the backend and returns its ID.
export async function submitIncident(report: IncidentReport): Promise<number> {
  const response = await apiClient.post<{ id: number }>('/incidents', report);
  return response.data.id;
}

export interface IncidentSummary {
  id: number;
  name: string;
  description: string;
  type: string;
  severity: string;
  latitude: number;
  longitude: number;
  reportedAt: string;
}

// Gets the reports that no admin has checked yet.
export async function getNewIncidents(): Promise<IncidentSummary[]> {
  const response = await apiClient.get<IncidentSummary[]>('/incidents/new');
  return response.data;
}

// Rejects a report and saves the reason.
export async function rejectIncident(id: number, reason: string): Promise<void> {
  await apiClient.post(`/incidents/${id}/reject`, { reason });
}
