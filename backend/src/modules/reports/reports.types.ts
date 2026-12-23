export type ReportType = 'summary' | 'categories' | 'response-times' | 'regions' | 'incidents';

export const VALID_REPORT_TYPES: ReadonlyArray<ReportType> = [
  'summary',
  'categories',
  'response-times',
  'regions',
  'incidents',
];

export interface ReportFilters {
  from?: string;
  to?: string;
  category?: string;
  severity?: string;
  region?: string;
}

export interface Coordinates {
  longitude: number;
  latitude: number;
}

export interface ReportSummary {
  totalDisasters: number;
  totalIncidents: number;
  resolvedIncidents: number;
  activeIncidents: number;
  affectedRegions: number;
  avgVerificationMinutes: number | null;
  avgAllocationMinutes: number | null;
  avgDispatchMinutes: number | null;
  avgResolutionMinutes: number | null;
}

export interface CategoryBreakdownItem {
  category: string;
  disasterCount: number;
  incidentCount: number;
  highSeverityCount: number;
  avgResolutionMinutes: number | null;
}

export interface SeverityBreakdownItem {
  severity: string;
  levelNo: number;
  color: string | null;
  disasterCount: number;
  incidentCount: number;
  sharePercent: number;
}

export interface TrendPoint {
  period: string;
  disasterCount: number;
  incidentCount: number;
}

export interface RegionReportItem {
  regionName: string;
  disasterCount: number;
  incidentCount: number;
  highestSeverity: string;
  coordinates: Coordinates | null;
}

export interface DisasterHistoryRecord {
  disasterId: number;
  disasterName: string;
  category: string;
  severity: string;
  severityColor: string | null;
  status: string;
  regionName: string;
  linkedIncidentCount: number;
  createdAt: string;
  coordinates: Coordinates | null;
}

export interface IncidentResponseRecord {
  incidentId: number;
  name: string;
  category: string;
  severity: string;
  severityColor: string | null;
  status: string;
  disasterName: string | null;
  regionName: string;
  recordedAt: string;
  viewedAt: string | null;
  allocatedAt: string | null;
  dispatchedAt: string | null;
  resolvedAt: string | null;
  verificationMinutes: number | null;
  allocationMinutes: number | null;
  dispatchMinutes: number | null;
  resolutionMinutes: number | null;
}

export interface ResponseTimeReport {
  avgVerificationMinutes: number | null;
  avgAllocationMinutes: number | null;
  avgDispatchMinutes: number | null;
  avgResolutionMinutes: number | null;
  measuredCount: number;
  byCategory: Array<{
    category: string;
    incidentCount: number;
    avgVerificationMinutes: number | null;
    avgDispatchMinutes: number | null;
    avgResolutionMinutes: number | null;
  }>;
  records: IncidentResponseRecord[];
}

export interface AnalyticsDashboardResponse {
  generatedAt: string;
  filters: ReportFilters;
  summary: ReportSummary;
  byCategory: CategoryBreakdownItem[];
  bySeverity: SeverityBreakdownItem[];
  trends: TrendPoint[];
  responseTimes: ResponseTimeReport;
  regions: RegionReportItem[];
  disasters: DisasterHistoryRecord[];
  filterOptions: {
    categories: string[];
    severities: string[];
    regions: string[];
  };
}
