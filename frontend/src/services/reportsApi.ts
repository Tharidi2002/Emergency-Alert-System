import axios from 'axios';
import { apiClient } from './api';
import type { AnalyticsDashboardResponse, ReportFilters, ReportType } from '../types/reports';
import type { ActorSession } from '../types/status';

function cleanParams(filters: ReportFilters): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.from) params.from = filters.from;
  if (filters.to) params.to = filters.to;
  if (filters.category) params.category = filters.category;
  if (filters.severity) params.severity = filters.severity;
  if (filters.region) params.region = filters.region;
  return params;
}

export async function getAnalyticsDashboard(
  filters: ReportFilters,
  _actor?: ActorSession,
): Promise<AnalyticsDashboardResponse> {
  void _actor;
  const response = await apiClient.get<AnalyticsDashboardResponse>('/reports/dashboard', {
    params: cleanParams(filters),
  });
  return response.data;
}

async function extractBlobError(error: unknown): Promise<string | null> {
  if (!axios.isAxiosError(error)) return null;
  const data = error.response?.data as unknown;
  if (data && typeof data === 'object' && 'text' in data && typeof data.text === 'function') {
    try {
      const rawText = await (data as Blob).text();
      const parsed = JSON.parse(rawText) as { error?: string; message?: string };
      const msg = parsed.error || parsed.message;
      if (typeof msg === 'string' && msg.trim().length > 0) return msg;
    } catch {
      return null;
    }
  }
  return null;
}

export async function downloadReportExport(
  format: 'csv' | 'pdf',
  reportType: ReportType,
  filters: ReportFilters,
  _actor?: ActorSession,
): Promise<{ blob: Blob; filename: string }> {
  void _actor;
  try {
    const response = await apiClient.get<Blob>(`/reports/export/${format}`, {
      params: { ...cleanParams(filters), reportType },
      responseType: 'blob',
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `dmeas-${reportType}-report-${dateStamp}.${format}`;
    return { blob: response.data, filename };
  } catch (error) {
    const serverMessage = await extractBlobError(error);
    if (serverMessage) throw new Error(serverMessage);
    throw error;
  }
}
