import { HttpError } from '../../utils/httpError';
import type { ActorContext } from '../../middlewares/roleContext';
import type mysql from 'mysql2/promise';
import { executeReadQuery, type SqlParam } from '../../config/db';
import { deriveDisasterStatus } from '../status/status.service';
import type {
  AnalyticsDashboardResponse,
  CategoryBreakdownItem,
  Coordinates,
  DisasterHistoryRecord,
  IncidentResponseRecord,
  RegionReportItem,
  ReportFilters,
  ResponseTimeReport,
  SeverityBreakdownItem,
  TrendPoint,
} from './reports.types';

interface DisasterReportRow extends mysql.RowDataPacket {
  DI_ID: number;
  DisasterName: string;
  EventCreatedAt: Date | string;
  TypeName: string;
  Level_Name: string;
  Level_No: number;
  Color: string | null;
  StatusName: string;
  Longitude: number | null;
  Latitude: number | null;
  RegionNames: string | null;
  LinkedIncidentCount: number;
  LinkedIncidentStatuses?: string | null;
}

interface IncidentReportRow extends mysql.RowDataPacket {
  IN_ID: number;
  Name: string;
  RecordedAt: Date | string;
  ViewedAt: Date | string | null;
  TypeName: string;
  Level_Name: string;
  Level_No: number;
  Color: string | null;
  StatusName: string;
  DI_ID: number | null;
  DisasterName: string | null;
  Longitude: number | null;
  Latitude: number | null;
  FirstAllocatedAt: Date | string | null;
  FirstDispatchedAt: Date | string | null;
  ResolvedAt: Date | string | null;
  RegionNames: string | null;
}

const CLOSED_STATUSES = new Set(['resolved', 'closed', 'completed']);

function toIsoString(value: Date | string | null): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function toCoords(longitude: number | null, latitude: number | null): Coordinates | null {
  if (longitude === null || latitude === null) {
    return null;
  }
  return { longitude: Number(longitude), latitude: Number(latitude) };
}

// Calculate elapsed minutes between two timestamps
function minutesBetween(start: string | null, end: string | null): number | null {
  if (!start || !end) {
    return null;
  }
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return null;
  }
  return Math.round(((endMs - startMs) / 60000) * 10) / 10;
}

function averageOrNull(values: Array<number | null>): number | null {
  const valid = values.filter((val): val is number => val !== null);
  if (valid.length === 0) {
    return null;
  }
  const sum = valid.reduce((total, num) => total + num, 0);
  return Math.round((sum / valid.length) * 10) / 10;
}

function parseRegions(raw: string | null): string[] {
  if (!raw || raw.trim().length === 0) {
    return ['Unassigned Region'];
  }
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function buildWhereParts(
  dateColumn: string,
  filters: ReportFilters,
): { clauses: string[]; params: SqlParam[] } {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

  if (filters.from) {
    clauses.push(`${dateColumn} >= ?`);
    params.push(`${filters.from} 00:00:00`);
  }
  if (filters.to) {
    clauses.push(`${dateColumn} <= ?`);
    params.push(`${filters.to} 23:59:59`);
  }
  if (filters.category) {
    clauses.push('LOWER(dt.TypeName) = LOWER(?)');
    params.push(filters.category);
  }
  if (filters.severity) {
    clauses.push('LOWER(sl.Level_Name) = LOWER(?)');
    params.push(filters.severity);
  }

  return { clauses, params };
}

function matchesRegion(regionNames: string | null, filterRegion?: string): boolean {
  if (!filterRegion) {
    return true;
  }
  const target = filterRegion.trim().toLowerCase();
  return parseRegions(regionNames).some((name) => name.toLowerCase().includes(target));
}

async function fetchRawData(filters: ReportFilters, actor?: ActorContext): Promise<{
  disasterRows: DisasterReportRow[];
  incidentRows: IncidentReportRow[];
}> {
  const disasterFilter = buildWhereParts('d.EventCreatedAt', filters);
  const incidentFilter = buildWhereParts('i.RecordedAt', filters);

  if (actor?.role === 'Government_Officer') {
    if (actor.authorityTypeId === undefined) {
      throw new HttpError(403, 'Government officer account has no verified authority membership.');
    }
    disasterFilter.clauses.push(`EXISTS (
      SELECT 1
      FROM disaster_incidents di_scope
      INNER JOIN incident_allocation ia_scope ON di_scope.IN_ID = ia_scope.IN_ID
      INNER JOIN user_info officer_scope ON ia_scope.U_ID = officer_scope.U_ID
      WHERE di_scope.DI_ID = d.DI_ID
        AND officer_scope.AuthorityTypeID = ?
    )`);
    disasterFilter.params.push(actor.authorityTypeId);

    incidentFilter.clauses.push(`EXISTS (
      SELECT 1
      FROM incident_allocation ia_scope
      INNER JOIN user_info officer_scope ON ia_scope.U_ID = officer_scope.U_ID
      WHERE ia_scope.IN_ID = i.IN_ID
        AND officer_scope.AuthorityTypeID = ?
    )`);
    incidentFilter.params.push(actor.authorityTypeId);
  }

  const disasterWhere =
    disasterFilter.clauses.length > 0 ? `WHERE ${disasterFilter.clauses.join(' AND ')}` : '';
  const incidentWhere =
    incidentFilter.clauses.length > 0
      ? `WHERE i.IsDeleted = 0 AND ${incidentFilter.clauses.join(' AND ')}`
      : 'WHERE i.IsDeleted = 0';

  const [rawDisasters, rawIncidents] = await Promise.all([
    executeReadQuery<DisasterReportRow[]>(
      `SELECT
         d.DI_ID,
         d.DisasterName,
         d.EventCreatedAt,
         dt.TypeName,
         sl.Level_Name,
         sl.Level_No,
         sl.Color,
         COALESCE(st.StatusName, 'Unassigned') AS StatusName,
         ST_X(d.Location) AS Longitude,
         ST_Y(d.Location) AS Latitude,
         (
           SELECT GROUP_CONCAT(DISTINCT da.AreaName ORDER BY da.AreaName SEPARATOR ', ')
           FROM disaster_areas da
           WHERE da.DI_ID = d.DI_ID
         ) AS RegionNames,
         (
           SELECT COUNT(*)
           FROM disaster_incidents di
           INNER JOIN incidents i ON di.IN_ID = i.IN_ID
           WHERE di.DI_ID = d.DI_ID AND i.IsDeleted = 0
         ) AS LinkedIncidentCount,
         (
           SELECT GROUP_CONCAT(ist.StatusName SEPARATOR '||')
           FROM disaster_incidents di
           INNER JOIN incidents i ON di.IN_ID = i.IN_ID
           INNER JOIN status_types ist ON i.StatusID = ist.ST_ID
           WHERE di.DI_ID = d.DI_ID AND i.IsDeleted = 0
         ) AS LinkedIncidentStatuses
       FROM disasters d
       INNER JOIN disaster_types dt ON d.DT_ID = dt.DT_ID
       INNER JOIN severity_levels sl ON d.SL_ID = sl.SL_ID
       LEFT JOIN status_types st ON d.StatusID = st.ST_ID
       ${disasterWhere}
       ORDER BY d.EventCreatedAt DESC`,
      disasterFilter.params,
    ),
    executeReadQuery<IncidentReportRow[]>(
      `SELECT
         i.IN_ID,
         i.Name,
         i.RecordedAt,
         i.ViewedAt,
         dt.TypeName,
         sl.Level_Name,
         sl.Level_No,
         sl.Color,
         st.StatusName,
         di.DI_ID,
         d.DisasterName,
         ST_X(i.Location) AS Longitude,
         ST_Y(i.Location) AS Latitude,
         (
           SELECT MIN(ia.AddedAt)
           FROM incident_allocation ia
           WHERE ia.IN_ID = i.IN_ID
         ) AS FirstAllocatedAt,
         (
           SELECT MIN(ta.AddedAt)
           FROM incident_allocation ia
           INNER JOIN team_allocation ta ON ia.AL_ID = ta.AL_ID
           WHERE ia.IN_ID = i.IN_ID
         ) AS FirstDispatchedAt,
         (
           SELECT MIN(ish.EffectedAt)
           FROM incident_status ish
           INNER JOIN status_types st2 ON ish.ST_ID = st2.ST_ID
           WHERE ish.IN_ID = i.IN_ID
             AND LOWER(st2.StatusName) IN ('resolved', 'closed', 'completed')
         ) AS ResolvedAt,
         (
           SELECT GROUP_CONCAT(DISTINCT da.AreaName ORDER BY da.AreaName SEPARATOR ', ')
           FROM disaster_areas da
           WHERE da.DI_ID = di.DI_ID
         ) AS RegionNames
       FROM incidents i
       INNER JOIN disaster_types dt ON i.DT_ID = dt.DT_ID
       INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
       INNER JOIN status_types st ON i.StatusID = st.ST_ID
       LEFT JOIN disaster_incidents di ON i.IN_ID = di.IN_ID
       LEFT JOIN disasters d ON di.DI_ID = d.DI_ID
       ${incidentWhere}
       ORDER BY i.RecordedAt DESC`,
      incidentFilter.params,
    ),
  ]);

  const disasterRows = rawDisasters.filter((row) => matchesRegion(row.RegionNames, filters.region));
  const incidentRows = rawIncidents.filter((row) => matchesRegion(row.RegionNames, filters.region));

  return { disasterRows, incidentRows };
}

function buildIncidentRecords(rows: IncidentReportRow[]): IncidentResponseRecord[] {
  return rows.map((row) => {
    const recordedAt = toIsoString(row.RecordedAt) ?? String(row.RecordedAt);
    const viewedAt = toIsoString(row.ViewedAt);
    const allocatedAt = toIsoString(row.FirstAllocatedAt);
    const dispatchedAt = toIsoString(row.FirstDispatchedAt);
    const resolvedAt = toIsoString(row.ResolvedAt);

    return {
      incidentId: Number(row.IN_ID),
      name: row.Name,
      category: row.TypeName,
      severity: row.Level_Name,
      severityColor: row.Color,
      status: row.StatusName,
      disasterName: row.DisasterName,
      regionName: parseRegions(row.RegionNames).join(', '),
      recordedAt,
      viewedAt,
      allocatedAt,
      dispatchedAt,
      resolvedAt,
      verificationMinutes: minutesBetween(recordedAt, viewedAt),
      allocationMinutes: minutesBetween(recordedAt, allocatedAt),
      dispatchMinutes: minutesBetween(recordedAt, dispatchedAt),
      resolutionMinutes: minutesBetween(recordedAt, resolvedAt),
    };
  });
}

function buildDisasterRecords(rows: DisasterReportRow[]): DisasterHistoryRecord[] {
  return rows.map((row) => {
    const directStatus = row.StatusName === 'Unassigned' ? null : row.StatusName;
    const linkedStatuses = row.LinkedIncidentStatuses
      ? row.LinkedIncidentStatuses.split('||')
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      : [];
    const derived = deriveDisasterStatus(directStatus, linkedStatuses);

    return {
      disasterId: Number(row.DI_ID),
      disasterName: row.DisasterName,
      category: row.TypeName,
      severity: row.Level_Name,
      severityColor: row.Color,
      status: derived.displayStatus,
      regionName: parseRegions(row.RegionNames).join(', '),
      linkedIncidentCount: Number(row.LinkedIncidentCount ?? 0),
      createdAt: toIsoString(row.EventCreatedAt) ?? String(row.EventCreatedAt),
      coordinates: toCoords(row.Longitude, row.Latitude),
    };
  });
}

function buildCategoryBreakdown(
  disasterRows: DisasterReportRow[],
  incidents: IncidentResponseRecord[],
): CategoryBreakdownItem[] {
  const map = new Map<
    string,
    {
      disasterCount: number;
      incidentCount: number;
      highSeverityCount: number;
      resolutionValues: Array<number | null>;
    }
  >();

  const ensureEntry = (
    name: string,
  ): {
    disasterCount: number;
    incidentCount: number;
    highSeverityCount: number;
    resolutionValues: Array<number | null>;
  } => {
    let entry = map.get(name);
    if (!entry) {
      entry = { disasterCount: 0, incidentCount: 0, highSeverityCount: 0, resolutionValues: [] };
      map.set(name, entry);
    }
    return entry;
  };

  for (const row of disasterRows) {
    const entry = ensureEntry(row.TypeName);
    entry.disasterCount += 1;
    if (Number(row.Level_No) >= 3 || row.Level_Name.toLowerCase() === 'high') {
      entry.highSeverityCount += 1;
    }
  }

  for (const inc of incidents) {
    const entry = ensureEntry(inc.category);
    entry.incidentCount += 1;
    entry.resolutionValues.push(inc.resolutionMinutes);
  }

  return Array.from(map.entries())
    .map(([category, data]) => ({
      category,
      disasterCount: data.disasterCount,
      incidentCount: data.incidentCount,
      highSeverityCount: data.highSeverityCount,
      avgResolutionMinutes: averageOrNull(data.resolutionValues),
    }))
    .sort((a, b) => b.disasterCount + b.incidentCount - (a.disasterCount + a.incidentCount));
}

function buildSeverityBreakdown(
  disasterRows: DisasterReportRow[],
  incidentRows: IncidentReportRow[],
): SeverityBreakdownItem[] {
  const map = new Map<
    string,
    { levelNo: number; color: string | null; disasterCount: number; incidentCount: number }
  >();

  for (const row of disasterRows) {
    const existing = map.get(row.Level_Name);
    if (existing) {
      existing.disasterCount += 1;
    } else {
      map.set(row.Level_Name, {
        levelNo: Number(row.Level_No),
        color: row.Color,
        disasterCount: 1,
        incidentCount: 0,
      });
    }
  }

  for (const row of incidentRows) {
    const existing = map.get(row.Level_Name);
    if (existing) {
      existing.incidentCount += 1;
    } else {
      map.set(row.Level_Name, {
        levelNo: Number(row.Level_No),
        color: row.Color,
        disasterCount: 0,
        incidentCount: 1,
      });
    }
  }

  const totalCombined = disasterRows.length + incidentRows.length;
  const sorted = Array.from(map.entries())
    .map(([severity, data]) => ({
      severity,
      levelNo: data.levelNo,
      color: data.color,
      disasterCount: data.disasterCount,
      incidentCount: data.incidentCount,
      exact:
        totalCombined > 0
          ? ((data.disasterCount + data.incidentCount) / totalCombined) * 100
          : 0,
    }))
    .sort((a, b) => b.levelNo - a.levelNo);

  const shares = sorted.map((item) => Math.floor(item.exact));
  if (totalCombined > 0 && sorted.length > 0) {
    let remaining = 100 - shares.reduce((sum, val) => sum + val, 0);
    const remainderOrder = sorted
      .map((item, idx) => ({ idx, rem: item.exact - shares[idx], levelNo: item.levelNo }))
      .sort((a, b) => (b.rem !== a.rem ? b.rem - a.rem : b.levelNo - a.levelNo));
    for (let i = 0; i < remainderOrder.length && remaining > 0; i += 1) {
      shares[remainderOrder[i].idx] += 1;
      remaining -= 1;
    }
  }

  return sorted.map((item, idx) => ({
    severity: item.severity,
    levelNo: item.levelNo,
    color: item.color,
    disasterCount: item.disasterCount,
    incidentCount: item.incidentCount,
    sharePercent: shares[idx] ?? 0,
  }));
}

function buildTrends(
  disasters: DisasterHistoryRecord[],
  incidents: IncidentResponseRecord[],
): TrendPoint[] {
  const map = new Map<string, { disasterCount: number; incidentCount: number }>();

  // Group records by YYYY-MM month key
  const addPoint = (iso: string, field: 'disasterCount' | 'incidentCount'): void => {
    const key = iso.slice(0, 7);
    const current = map.get(key) ?? { disasterCount: 0, incidentCount: 0 };
    current[field] += 1;
    map.set(key, current);
  };

  for (const item of disasters) {
    addPoint(item.createdAt, 'disasterCount');
  }
  for (const item of incidents) {
    addPoint(item.recordedAt, 'incidentCount');
  }

  return Array.from(map.entries())
    .map(([period, counts]) => ({
      period,
      disasterCount: counts.disasterCount,
      incidentCount: counts.incidentCount,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

function buildResponseTimeReport(incidents: IncidentResponseRecord[]): ResponseTimeReport {
  const byCategoryMap = new Map<string, IncidentResponseRecord[]>();
  for (const item of incidents) {
    const list = byCategoryMap.get(item.category) ?? [];
    list.push(item);
    byCategoryMap.set(item.category, list);
  }

  const byCategory = Array.from(byCategoryMap.entries())
    .map(([category, items]) => ({
      category,
      incidentCount: items.length,
      avgVerificationMinutes: averageOrNull(items.map((i) => i.verificationMinutes)),
      avgDispatchMinutes: averageOrNull(items.map((i) => i.dispatchMinutes)),
      avgResolutionMinutes: averageOrNull(items.map((i) => i.resolutionMinutes)),
    }))
    .sort((a, b) => b.incidentCount - a.incidentCount);

  const measuredCount = incidents.filter(
    (item) =>
      item.verificationMinutes !== null ||
      item.dispatchMinutes !== null ||
      item.resolutionMinutes !== null,
  ).length;

  return {
    avgVerificationMinutes: averageOrNull(incidents.map((i) => i.verificationMinutes)),
    avgAllocationMinutes: averageOrNull(incidents.map((i) => i.allocationMinutes)),
    avgDispatchMinutes: averageOrNull(incidents.map((i) => i.dispatchMinutes)),
    avgResolutionMinutes: averageOrNull(incidents.map((i) => i.resolutionMinutes)),
    measuredCount,
    byCategory,
    records: incidents,
  };
}

function buildRegionReport(
  disasterRows: DisasterReportRow[],
  incidentRows: IncidentReportRow[],
): RegionReportItem[] {
  const map = new Map<
    string,
    {
      disasterCount: number;
      incidentCount: number;
      highestLevelNo: number;
      highestSeverity: string;
      coordinates: Coordinates | null;
    }
  >();

  const ensureRegion = (
    name: string,
    levelNo: number,
    levelName: string,
    coords: Coordinates | null,
  ): {
    disasterCount: number;
    incidentCount: number;
    highestLevelNo: number;
    highestSeverity: string;
    coordinates: Coordinates | null;
  } => {
    let entry = map.get(name);
    if (!entry) {
      entry = {
        disasterCount: 0,
        incidentCount: 0,
        highestLevelNo: levelNo,
        highestSeverity: levelName,
        coordinates: coords,
      };
      map.set(name, entry);
    } else {
      if (levelNo > entry.highestLevelNo) {
        entry.highestLevelNo = levelNo;
        entry.highestSeverity = levelName;
      }
      if (!entry.coordinates && coords) {
        entry.coordinates = coords;
      }
    }
    return entry;
  };

  for (const row of disasterRows) {
    const coords = toCoords(row.Longitude, row.Latitude);
    for (const region of parseRegions(row.RegionNames)) {
      const entry = ensureRegion(region, Number(row.Level_No), row.Level_Name, coords);
      entry.disasterCount += 1;
    }
  }

  for (const row of incidentRows) {
    const coords = toCoords(row.Longitude, row.Latitude);
    for (const region of parseRegions(row.RegionNames)) {
      const entry = ensureRegion(region, Number(row.Level_No), row.Level_Name, coords);
      entry.incidentCount += 1;
    }
  }

  return Array.from(map.entries())
    .map(([regionName, data]) => ({
      regionName,
      disasterCount: data.disasterCount,
      incidentCount: data.incidentCount,
      highestSeverity: data.highestSeverity,
      coordinates: data.coordinates,
    }))
    .sort((a, b) => b.disasterCount + b.incidentCount - (a.disasterCount + a.incidentCount));
}

export async function getAnalyticsDashboard(
  filters: ReportFilters,
  actor?: ActorContext,
): Promise<AnalyticsDashboardResponse> {
  const { disasterRows, incidentRows } = await fetchRawData(filters, actor);

  const disasters = buildDisasterRecords(disasterRows);
  const incidents = buildIncidentRecords(incidentRows);
  const byCategory = buildCategoryBreakdown(disasterRows, incidents);
  const bySeverity = buildSeverityBreakdown(disasterRows, incidentRows);
  const trends = buildTrends(disasters, incidents);
  const responseTimes = buildResponseTimeReport(incidents);
  const regions = buildRegionReport(disasterRows, incidentRows);

  const resolvedIncidents = incidents.filter((item) =>
    CLOSED_STATUSES.has(item.status.trim().toLowerCase()),
  ).length;

  const categories = Array.from(
    new Set([...disasterRows.map((d) => d.TypeName), ...incidentRows.map((i) => i.TypeName)]),
  ).sort();
  const severities = Array.from(
    new Set([...disasterRows.map((d) => d.Level_Name), ...incidentRows.map((i) => i.Level_Name)]),
  );
  const regionList = regions.map((r) => r.regionName).sort();

  return {
    generatedAt: new Date().toISOString(),
    filters,
    summary: {
      totalDisasters: disasters.length,
      totalIncidents: incidents.length,
      resolvedIncidents,
      activeIncidents: incidents.length - resolvedIncidents,
      affectedRegions: regions.filter((r) => r.regionName !== 'Unassigned Region').length,
      avgVerificationMinutes: responseTimes.avgVerificationMinutes,
      avgAllocationMinutes: responseTimes.avgAllocationMinutes,
      avgDispatchMinutes: responseTimes.avgDispatchMinutes,
      avgResolutionMinutes: responseTimes.avgResolutionMinutes,
    },
    byCategory,
    bySeverity,
    trends,
    responseTimes,
    regions,
    disasters,
    filterOptions: {
      categories,
      severities,
      regions: regionList,
    },
  };
}
