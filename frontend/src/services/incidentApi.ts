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
