import type {
  AnalyticsDashboardResponse,
  DisasterHistoryRecord,
  IncidentResponseRecord,
  ReportFilters,
  ReportType,
} from '../types/reports';

const SAMPLE_DISASTERS: DisasterHistoryRecord[] = [
  {
    disasterId: 10,
    disasterName: 'Kelani River Flood',
    category: 'Flood',
    severity: 'High',
    severityColor: '#DC2626',
    status: 'In Progress',
    regionName: 'Colombo North',
    linkedIncidentCount: 2,
    createdAt: '2026-12-18T08:00:00.000Z',
    coordinates: { latitude: 6.9271, longitude: 79.8612 },
  },
  {
    disasterId: 11,
    disasterName: 'Western Coast Storm Watch',
    category: 'Storm',
    severity: 'Medium',
    severityColor: '#D97706',
    status: 'Monitoring',
    regionName: 'Gampaha Coastal',
    linkedIncidentCount: 1,
    createdAt: '2026-12-10T06:30:00.000Z',
    coordinates: { latitude: 6.9319, longitude: 79.8478 },
  },
  {
    disasterId: 12,
    disasterName: 'Kandy Hillside Landslide',
    category: 'Landslide',
    severity: 'High',
    severityColor: '#DC2626',
    status: 'Closed',
    regionName: 'Kandy Central',
    linkedIncidentCount: 1,
    createdAt: '2026-11-22T09:15:00.000Z',
    coordinates: { latitude: 7.2906, longitude: 80.6337 },
  },
  {
    disasterId: 13,
    disasterName: 'Galle Urban Flash Flood',
    category: 'Flood',
    severity: 'Low',
    severityColor: '#16A34A',
    status: 'Resolved',
    regionName: 'Galle District',
    linkedIncidentCount: 1,
    createdAt: '2026-10-14T11:00:00.000Z',
    coordinates: { latitude: 6.0535, longitude: 80.221 },
  },
];

const SAMPLE_INCIDENTS: IncidentResponseRecord[] = [
  {
    incidentId: 101,
    name: 'Bridge Approach Submerged',
    category: 'Flood',
    severity: 'High',
    severityColor: '#DC2626',
    status: 'In Progress',
    disasterName: 'Kelani River Flood',
    regionName: 'Colombo North',
    recordedAt: '2026-12-18T08:15:00.000Z',
    viewedAt: '2026-12-18T08:25:00.000Z',
    allocatedAt: '2026-12-18T08:30:00.000Z',
    dispatchedAt: '2026-12-18T08:40:00.000Z',
    resolvedAt: null,
    verificationMinutes: 10,
    allocationMinutes: 15,
    dispatchMinutes: 25,
    resolutionMinutes: null,
  },
  {
    incidentId: 102,
    name: 'Low-Lying Homes Evacuated',
    category: 'Flood',
    severity: 'High',
    severityColor: '#DC2626',
    status: 'Resolved',
    disasterName: 'Kelani River Flood',
    regionName: 'Colombo North',
    recordedAt: '2026-12-18T09:00:00.000Z',
    viewedAt: '2026-12-18T09:08:00.000Z',
    allocatedAt: '2026-12-18T09:15:00.000Z',
    dispatchedAt: '2026-12-18T09:22:00.000Z',
    resolvedAt: '2026-12-18T11:30:00.000Z',
    verificationMinutes: 8,
    allocationMinutes: 15,
    dispatchMinutes: 22,
    resolutionMinutes: 150,
  },
  {
    incidentId: 103,
    name: 'Fallen Trees Blocking Highway',
    category: 'Storm',
    severity: 'Medium',
    severityColor: '#D97706',
    status: 'Resolved',
    disasterName: 'Western Coast Storm Watch',
    regionName: 'Gampaha Coastal',
    recordedAt: '2026-12-10T07:00:00.000Z',
    viewedAt: '2026-12-10T07:12:00.000Z',
    allocatedAt: '2026-12-10T07:20:00.000Z',
    dispatchedAt: '2026-12-10T07:35:00.000Z',
    resolvedAt: '2026-12-10T09:00:00.000Z',
    verificationMinutes: 12,
    allocationMinutes: 20,
    dispatchMinutes: 35,
    resolutionMinutes: 120,
  },
  {
    incidentId: 104,
    name: 'Slope Debris Cleared',
    category: 'Landslide',
    severity: 'High',
    severityColor: '#DC2626',
    status: 'Closed',
    disasterName: 'Kandy Hillside Landslide',
    regionName: 'Kandy Central',
    recordedAt: '2026-11-22T09:30:00.000Z',
    viewedAt: '2026-11-22T09:44:00.000Z',
    allocatedAt: '2026-11-22T09:50:00.000Z',
    dispatchedAt: '2026-11-22T10:05:00.000Z',
    resolvedAt: '2026-11-22T13:10:00.000Z',
    verificationMinutes: 14,
    allocationMinutes: 20,
    dispatchMinutes: 35,
    resolutionMinutes: 220,
  },
  {
    incidentId: 105,
    name: 'Drainage Pump Deployed',
    category: 'Flood',
    severity: 'Low',
    severityColor: '#16A34A',
    status: 'Resolved',
    disasterName: 'Galle Urban Flash Flood',
    regionName: 'Galle District',
    recordedAt: '2026-10-14T11:20:00.000Z',
    viewedAt: '2026-10-14T11:30:00.000Z',
    allocatedAt: '2026-10-14T11:40:00.000Z',
    dispatchedAt: '2026-10-14T11:50:00.000Z',
    resolvedAt: '2026-10-14T12:50:00.000Z',
    verificationMinutes: 10,
    allocationMinutes: 20,
    dispatchMinutes: 30,
    resolutionMinutes: 90,
  },
];

function avg(nums: Array<number | null>): number | null {
  const valid = nums.filter((n): n is number => n !== null);
  if (valid.length === 0) return null;
  return Math.round((valid.reduce((s, v) => s + v, 0) / valid.length) * 10) / 10;
}

function inRange(iso: string, from?: string, to?: string): boolean {
  const day = iso.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function buildSampleAnalytics(filters: ReportFilters): AnalyticsDashboardResponse {
  const disasters = SAMPLE_DISASTERS.filter((item) => {
    if (!inRange(item.createdAt, filters.from, filters.to)) return false;
    if (filters.category && item.category.toLowerCase() !== filters.category.toLowerCase()) {
      return false;
    }
    if (filters.severity && item.severity.toLowerCase() !== filters.severity.toLowerCase()) {
      return false;
    }
    if (filters.region && !item.regionName.toLowerCase().includes(filters.region.toLowerCase())) {
      return false;
    }
    return true;
  });

  const incidents = SAMPLE_INCIDENTS.filter((item) => {
    if (!inRange(item.recordedAt, filters.from, filters.to)) return false;
    if (filters.category && item.category.toLowerCase() !== filters.category.toLowerCase()) {
      return false;
    }
    if (filters.severity && item.severity.toLowerCase() !== filters.severity.toLowerCase()) {
      return false;
    }
    if (filters.region && !item.regionName.toLowerCase().includes(filters.region.toLowerCase())) {
      return false;
    }
    return true;
  });

  const categories = Array.from(
    new Set([...disasters.map((d) => d.category), ...incidents.map((i) => i.category)]),
  );

  const byCategory = categories.map((cat) => {
    const dItems = disasters.filter((d) => d.category === cat);
    const iItems = incidents.filter((i) => i.category === cat);
    return {
      category: cat,
      disasterCount: dItems.length,
      incidentCount: iItems.length,
      highSeverityCount: dItems.filter((d) => d.severity === 'High').length,
      avgResolutionMinutes: avg(iItems.map((i) => i.resolutionMinutes)),
    };
  });

  const sevMeta: Array<{ name: string; levelNo: number; color: string }> = [
    { name: 'High', levelNo: 3, color: '#DC2626' },
    { name: 'Medium', levelNo: 2, color: '#D97706' },
    { name: 'Low', levelNo: 1, color: '#16A34A' },
  ];
  const totalAll = disasters.length + incidents.length;
  const bySeverity = sevMeta
    .map((sev) => {
      const dCount = disasters.filter((d) => d.severity === sev.name).length;
      const iCount = incidents.filter((i) => i.severity === sev.name).length;
      return {
        severity: sev.name,
        levelNo: sev.levelNo,
        color: sev.color,
        disasterCount: dCount,
        incidentCount: iCount,
        sharePercent: totalAll > 0 ? Math.round(((dCount + iCount) / totalAll) * 100) : 0,
      };
    })
    .filter((s) => s.disasterCount + s.incidentCount > 0);

  const trendMap = new Map<string, { disasterCount: number; incidentCount: number }>();
  for (const d of disasters) {
    const key = d.createdAt.slice(0, 7);
    const cur = trendMap.get(key) ?? { disasterCount: 0, incidentCount: 0 };
    cur.disasterCount += 1;
    trendMap.set(key, cur);
  }
  for (const i of incidents) {
    const key = i.recordedAt.slice(0, 7);
    const cur = trendMap.get(key) ?? { disasterCount: 0, incidentCount: 0 };
    cur.incidentCount += 1;
    trendMap.set(key, cur);
  }
  const trends = Array.from(trendMap.entries())
    .map(([period, c]) => ({ period, ...c }))
    .sort((a, b) => a.period.localeCompare(b.period));

  const regionNames = Array.from(
    new Set([...disasters.map((d) => d.regionName), ...incidents.map((i) => i.regionName)]),
  );
  const regions = regionNames.map((reg) => {
    const dItems = disasters.filter((d) => d.regionName === reg);
    const iItems = incidents.filter((i) => i.regionName === reg);
    const hasHigh = dItems.some((d) => d.severity === 'High') || iItems.some((i) => i.severity === 'High');
    const hasMed = dItems.some((d) => d.severity === 'Medium') || iItems.some((i) => i.severity === 'Medium');
    return {
      regionName: reg,
      disasterCount: dItems.length,
      incidentCount: iItems.length,
      highestSeverity: hasHigh ? 'High' : hasMed ? 'Medium' : 'Low',
      coordinates: dItems[0]?.coordinates ?? null,
    };
  });

  const resolvedIncidents = incidents.filter((i) =>
    ['resolved', 'closed', 'completed'].includes(i.status.toLowerCase()),
  ).length;

  return {
    generatedAt: new Date().toISOString(),
    filters,
    summary: {
      totalDisasters: disasters.length,
      totalIncidents: incidents.length,
      resolvedIncidents,
      activeIncidents: incidents.length - resolvedIncidents,
      affectedRegions: regions.length,
      avgVerificationMinutes: avg(incidents.map((i) => i.verificationMinutes)),
      avgAllocationMinutes: avg(incidents.map((i) => i.allocationMinutes)),
      avgDispatchMinutes: avg(incidents.map((i) => i.dispatchMinutes)),
      avgResolutionMinutes: avg(incidents.map((i) => i.resolutionMinutes)),
    },
    byCategory,
    bySeverity,
    trends,
    responseTimes: {
      avgVerificationMinutes: avg(incidents.map((i) => i.verificationMinutes)),
      avgAllocationMinutes: avg(incidents.map((i) => i.allocationMinutes)),
      avgDispatchMinutes: avg(incidents.map((i) => i.dispatchMinutes)),
      avgResolutionMinutes: avg(incidents.map((i) => i.resolutionMinutes)),
      measuredCount: incidents.length,
      byCategory: categories.map((cat) => {
        const items = incidents.filter((i) => i.category === cat);
        return {
          category: cat,
          incidentCount: items.length,
          avgVerificationMinutes: avg(items.map((i) => i.verificationMinutes)),
          avgDispatchMinutes: avg(items.map((i) => i.dispatchMinutes)),
          avgResolutionMinutes: avg(items.map((i) => i.resolutionMinutes)),
        };
      }),
      records: incidents,
    },
    regions,
    disasters,
    filterOptions: {
      categories: ['Flood', 'Landslide', 'Storm'],
      severities: ['High', 'Medium', 'Low'],
      regions: ['Colombo North', 'Galle District', 'Gampaha Coastal', 'Kandy Central'],
    },
  };
}

// Local CSV builder for offline sample data testing
export function buildSampleCsv(
  reportType: ReportType,
  data: AnalyticsDashboardResponse,
): string | null {
  let headers: string[] = [];
  let rows: string[][] = [];

  if (reportType === 'categories') {
    headers = ['Category', 'Disasters', 'Incidents', 'High Severity', 'Avg Resolution (min)'];
    rows = data.byCategory.map((c) => [
      c.category,
      String(c.disasterCount),
      String(c.incidentCount),
      String(c.highSeverityCount),
      c.avgResolutionMinutes === null ? 'N/A' : String(c.avgResolutionMinutes),
    ]);
  } else if (reportType === 'response-times') {
    headers = ['Incident ID', 'Name', 'Category', 'Status', 'Verify (min)', 'Dispatch (min)', 'Resolve (min)'];
    rows = data.responseTimes.records.map((r) => [
      String(r.incidentId),
      r.name,
      r.category,
      r.status,
      r.verificationMinutes === null ? 'N/A' : String(r.verificationMinutes),
      r.dispatchMinutes === null ? 'N/A' : String(r.dispatchMinutes),
      r.resolutionMinutes === null ? 'N/A' : String(r.resolutionMinutes),
    ]);
  } else if (reportType === 'regions') {
    headers = ['Region', 'Disasters', 'Incidents', 'Highest Severity'];
    rows = data.regions.map((r) => [
      r.regionName,
      String(r.disasterCount),
      String(r.incidentCount),
      r.highestSeverity,
    ]);
  } else {
    headers = ['Disaster ID', 'Disaster Name', 'Category', 'Severity', 'Status', 'Region', 'Incidents'];
    rows = data.disasters.map((d) => [
      String(d.disasterId),
      d.disasterName,
      d.category,
      d.severity,
      d.status,
      d.regionName,
      String(d.linkedIncidentCount),
    ]);
  }

  if (rows.length === 0) {
    return null;
  }
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}
