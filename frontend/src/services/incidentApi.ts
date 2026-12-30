// Requests to the backend for incident reports.

import { Platform } from 'react-native';
import { apiClient } from '../module07/services/api';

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

export interface DisasterChoice {
  id: number;
  name: string;
  type: string;
}

// A verified report becomes a new disaster, or joins one that already exists.
export type Classification =
  | { kind: 'new'; disasterName: string; severityLevelId: number }
  | { kind: 'existing'; disasterId: number };

// Gets the disasters a report can be linked to.
export async function getDisasterChoices(): Promise<DisasterChoice[]> {
  const response = await apiClient.get<DisasterChoice[]>('/incidents/disasters');
  return response.data;
}

// Verifies a report and links it to a disaster.
export async function verifyIncident(id: number, choice: Classification): Promise<void> {
  await apiClient.post(`/incidents/${id}/verify`, choice);
}

export interface UploadFile {
  uri: string;
  mimeType?: string;
  fileName?: string | null;
  type?: string | null; // "image" or "video"
}

// Sends one photo or video for a report that is already saved.
export async function uploadEvidence(incidentId: number, file: UploadFile): Promise<void> {
  // A browser sends the file itself. A phone gets the file's address, and sends it from there.
  const content = Platform.OS === 'web' ? await (await fetch(file.uri)).blob() : { uri: file.uri };
  await apiClient.post(`/incidents/${incidentId}/attachments`, content, {
    // Without this, axios changes the phone's file into text, and the photo is broken.
    transformRequest: (data: unknown) => data,
    headers: {
      'Content-Type': file.mimeType ?? (file.type === 'video' ? 'video/mp4' : 'image/jpeg'),
      'X-File-Name': encodeURIComponent(file.fileName ?? 'file'),
    },
    timeout: 0, // A video can take a long time on a slow connection
  });
}

export interface AttachmentSummary {
  id: number;
  name: string;
  type: 'Image' | 'Video' | 'Other';
  status: 'Pending' | 'Uploaded' | 'Failed';
  link: string; // Stops working after 1 hour
}

// Gets the list of photos and videos for a report.
export async function getAttachments(incidentId: number): Promise<AttachmentSummary[]> {
  const response = await apiClient.get<AttachmentSummary[]>(`/incidents/${incidentId}/attachments`);
  return response.data;
}

// The address where one photo or video can be opened.
export function getAttachmentUrl(file: AttachmentSummary): string {
  return `${apiClient.defaults.baseURL}${file.link}`;
}

// Creates a disaster without a report, and returns its ID.
export async function createDisaster(disaster: IncidentReport): Promise<number> {
  const response = await apiClient.post<{ id: number }>('/incidents/disasters', disaster);
  return response.data.id;
}

export interface AdminNotification {
  id: number;
  message: string;
  incidentId: number;
  createdAt: string;
  viewed: boolean; // True when an admin has already opened the report
}

// Gets the admin's notifications about new reports, newest first.
export async function getNotifications(): Promise<AdminNotification[]> {
  const response = await apiClient.get<AdminNotification[]>('/incidents/notifications');
  return response.data;
}

// Tells the backend that the admin opened this report.
export async function markReportViewed(incidentId: number): Promise<void> {
  await apiClient.post(`/incidents/${incidentId}/viewed`);
}

export interface DisasterRecord {
  id: number;
  name: string;
  description: string | null;
  typeId: number;
  type: string;
  severityId: number;
  severity: string;
  latitude: number | null;
  longitude: number | null;
  createdAt: string;
  reportCount: number;
}

export interface LinkedReport {
  id: number;
  name: string;
  description: string | null;
  type: string;
  severity: string;
  reportedAt: string;
}

export interface DisasterDetails extends DisasterRecord {
  reports: LinkedReport[];
}

// Gets all the disasters, newest first.
export async function getDisasters(): Promise<DisasterRecord[]> {
  const response = await apiClient.get<DisasterRecord[]>('/incidents/disaster-records');
  return response.data;
}

// Gets one disaster and the reports that belong to it.
export async function getDisaster(id: number): Promise<DisasterDetails> {
  const response = await apiClient.get<DisasterDetails>(`/incidents/disaster-records/${id}`);
  return response.data;
}

// Saves the admin's changes to a disaster.
export async function updateDisaster(id: number, disaster: IncidentReport): Promise<void> {
  await apiClient.put(`/incidents/disaster-records/${id}`, disaster);
}

// Moves a report to another disaster.
export async function moveReport(reportId: number, disasterId: number): Promise<void> {
  await apiClient.put(`/incidents/${reportId}/disaster`, { disasterId });
}
