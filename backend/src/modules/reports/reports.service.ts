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
  AuthorityResourceItem,
  ResourceUtilisationReport,
  TeamUtilisationItem,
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
  VerifiedAt?: Date | string | null;
  AttachedAt?: Date | string | null;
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

// Match M01 for shared records. Read raw X/Y as longitude/latitude for both SRIDs.
// Project UTC DATETIME values as ISO text before mysql2 can apply the server's local zone.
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
  return parseRegions(regionNames).some((name) => name.toLowerCase() === target);
}

async function fetchRawData(filters: ReportFilters, actor?: ActorContext): Promise<{
  disasterRows: DisasterReportRow[];
  incidentRows: IncidentReportRow[];
}> {
  const disasterFilter = buildWhereParts('d.EventCreatedAt', filters);
  const incidentFilter = buildWhereParts('i.RecordedAt', filters);

  let officerAuthorityTypeId: number | undefined;
  if (actor?.role === 'Government_Officer') {
    if (actor.authorityTypeId === undefined) {
      throw new HttpError(403, 'Government officer account has no verified authority membership.');
    }
    officerAuthorityTypeId = actor.authorityTypeId;
    disasterFilter.clauses.push(`EXISTS (
      SELECT 1
      FROM disaster_incidents di_scope
      INNER JOIN incident_allocation ia_scope ON di_scope.IN_ID = ia_scope.IN_ID
      INNER JOIN user_info officer_scope ON ia_scope.U_ID = officer_scope.U_ID
      WHERE di_scope.DI_ID = d.DI_ID
        AND officer_scope.AuthorityTypeID = ?
    )`);
    disasterFilter.params.push(officerAuthorityTypeId);

    incidentFilter.clauses.push(`EXISTS (
      SELECT 1
      FROM incident_allocation ia_scope
      INNER JOIN user_info officer_scope ON ia_scope.U_ID = officer_scope.U_ID
      WHERE ia_scope.IN_ID = i.IN_ID
        AND officer_scope.AuthorityTypeID = ?
    )`);
    incidentFilter.params.push(officerAuthorityTypeId);
  }

  const disasterWhere =
    disasterFilter.clauses.length > 0 ? `WHERE ${disasterFilter.clauses.join(' AND ')}` : '';
  const incidentWhere =
    incidentFilter.clauses.length > 0
      ? `WHERE i.IsDeleted = 0 AND ${incidentFilter.clauses.join(' AND ')}`
      : 'WHERE i.IsDeleted = 0';

  const disasterAuthorityClause =
    officerAuthorityTypeId !== undefined
      ? ` AND EXISTS (
             SELECT 1
             FROM incident_allocation ia_sub
             INNER JOIN user_info ui_sub ON ia_sub.U_ID = ui_sub.U_ID
             WHERE ia_sub.IN_ID = i.IN_ID AND ui_sub.AuthorityTypeID = ?
           )`
      : '';
  const disasterSelectParams: SqlParam[] =
    officerAuthorityTypeId !== undefined ? [officerAuthorityTypeId, officerAuthorityTypeId] : [];

  const incidentAllocAuthorityJoin =
    officerAuthorityTypeId !== undefined
      ? ' INNER JOIN user_info officer_sub ON ia.U_ID = officer_sub.U_ID'
      : '';
  const incidentAllocAuthorityClause =
    officerAuthorityTypeId !== undefined ? ' AND officer_sub.AuthorityTypeID = ?' : '';
  const incidentSelectParams: SqlParam[] =
    officerAuthorityTypeId !== undefined ? [officerAuthorityTypeId, officerAuthorityTypeId] : [];

  const [rawDisasters, rawIncidents] = await Promise.all([
    executeReadQuery<DisasterReportRow[]>(
      `SELECT
         d.DI_ID,
         d.DisasterName,
         DATE_FORMAT(d.EventCreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS EventCreatedAt,
         dt.TypeName,
         sl.Level_Name,
         sl.Level_No,
         sl.Color,
         COALESCE(st.StatusName, 'Unassigned') AS StatusName,
         ST_X(ST_SRID(d.Location, 0)) AS Longitude,
         ST_Y(ST_SRID(d.Location, 0)) AS Latitude,
         (
           SELECT GROUP_CONCAT(DISTINCT da.AreaName ORDER BY da.AreaName SEPARATOR ', ')
           FROM disaster_areas da
           WHERE da.DI_ID = d.DI_ID
         ) AS RegionNames,
         (
           SELECT COUNT(*)
           FROM disaster_incidents di
           INNER JOIN incidents i ON di.IN_ID = i.IN_ID
           WHERE di.DI_ID = d.DI_ID AND i.IsDeleted = 0${disasterAuthorityClause}
         ) AS LinkedIncidentCount,
         (
           SELECT GROUP_CONCAT(ist.StatusName SEPARATOR '||')
           FROM disaster_incidents di
           INNER JOIN incidents i ON di.IN_ID = i.IN_ID
           INNER JOIN status_types ist ON i.StatusID = ist.ST_ID
           WHERE di.DI_ID = d.DI_ID AND i.IsDeleted = 0${disasterAuthorityClause}
         ) AS LinkedIncidentStatuses
       FROM disasters d
       INNER JOIN disaster_types dt ON d.DT_ID = dt.DT_ID
       INNER JOIN severity_levels sl ON d.SL_ID = sl.SL_ID
       LEFT JOIN status_types st ON d.StatusID = st.ST_ID
       ${disasterWhere}
       ORDER BY d.EventCreatedAt DESC`,
      [...disasterSelectParams, ...disasterFilter.params],
    ),
    executeReadQuery<IncidentReportRow[]>(
      `SELECT
         i.IN_ID,
         i.Name,
         DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS RecordedAt,
         DATE_FORMAT(i.ViewedAt, '%Y-%m-%dT%H:%i:%sZ') AS ViewedAt,
         (
           SELECT DATE_FORMAT(MIN(ish_v.EffectedAt), '%Y-%m-%dT%H:%i:%sZ')
           FROM incident_status ish_v
           INNER JOIN status_types st_v ON ish_v.ST_ID = st_v.ST_ID
           WHERE ish_v.IN_ID = i.IN_ID
             AND st_v.StatusScope = 'Administrator'
             AND LOWER(st_v.StatusName) = 'verified'
         ) AS VerifiedAt,
         DATE_FORMAT(di.AttachedAt, '%Y-%m-%dT%H:%i:%sZ') AS AttachedAt,
         dt.TypeName,
         sl.Level_Name,
         sl.Level_No,
         sl.Color,
         st.StatusName,
         di.DI_ID,
         d.DisasterName,
         ST_X(ST_SRID(i.Location, 0)) AS Longitude,
         ST_Y(ST_SRID(i.Location, 0)) AS Latitude,
         (
           SELECT DATE_FORMAT(MIN(ia.AddedAt), '%Y-%m-%dT%H:%i:%sZ')
           FROM incident_allocation ia${incidentAllocAuthorityJoin}
           WHERE ia.IN_ID = i.IN_ID${incidentAllocAuthorityClause}
         ) AS FirstAllocatedAt,
         (
           SELECT DATE_FORMAT(MIN(dispatch_event.ChangedAt), '%Y-%m-%dT%H:%i:%sZ')
           FROM incident_allocation ia
           INNER JOIN team_allocation ta ON ia.AL_ID = ta.AL_ID${incidentAllocAuthorityJoin}
           INNER JOIN team_allocation_status_history dispatch_event ON dispatch_event.TA_ID = ta.TA_ID
           INNER JOIN status_types dispatch_type ON dispatch_type.ST_ID = dispatch_event.ST_ID
           WHERE ia.IN_ID = i.IN_ID${incidentAllocAuthorityClause}
             AND dispatch_type.StatusScope = 'Authorities'
             AND LOWER(dispatch_type.StatusName) = 'dispatched'
         ) AS FirstDispatchedAt,
         (
           SELECT DATE_FORMAT(MIN(ish.EffectedAt), '%Y-%m-%dT%H:%i:%sZ')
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
      [...incidentSelectParams, ...incidentFilter.params],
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
    // Older M01 reports have only a disaster link. Opening a report is not verification.
    const verifiedAt =
      toIsoString(row.VerifiedAt ?? null) ??
      (row.DI_ID != null ? toIsoString(row.AttachedAt ?? null) : null);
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
      verificationMinutes: minutesBetween(recordedAt, verifiedAt),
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
  filterRegion?: string,
): RegionReportItem[] {
  const regionFilterKey = filterRegion?.trim().toLowerCase();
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
      if (regionFilterKey && region.toLowerCase() !== regionFilterKey) {
        continue;
      }
      const entry = ensureRegion(region, Number(row.Level_No), row.Level_Name, coords);
      entry.disasterCount += 1;
    }
  }

  for (const row of incidentRows) {
    const coords = toCoords(row.Longitude, row.Latitude);
    for (const region of parseRegions(row.RegionNames)) {
      if (regionFilterKey && region.toLowerCase() !== regionFilterKey) {
        continue;
      }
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

interface AllocationResourceRow extends mysql.RowDataPacket {
  AL_ID: number;
  IN_ID: number;
  AllocationStatus: string;
  AllocationAddedAt: Date | string;
  AuthorityTypeID: number | null;
  AuthorityName: string;
  TA_ID: number | null;
  AllocatedTo: number | null;
  ResponderName: string | null;
  ResponderUsername: string | null;
  TeamAddedAt: Date | string | null;
  TeamStatusName: string | null;
  IncidentStatusName: string;
  HadDeployment: number;
  TeamCompletedAt: Date | string | null;
  IncidentResolvedAt: Date | string | null;
  RegionNames: string | null;
}

interface RegisteredTeamRow extends mysql.RowDataPacket {
  ActiveNow: number;
  U_ID: number;
  ResponderName: string | null;
  Username: string;
  AuthorityTypeID: number | null;
  AuthorityName: string;
}

const RELEASED_OR_CANCELLED_STATUSES = new Set(['released', 'cancelled', 'rejected']);
const CLOSED_ALLOCATION_STATUSES = new Set([
  'completed',
  'resolved',
  'closed',
  'released',
  'cancelled',
  'rejected',
]);

async function fetchResourceRawData(
  filters: ReportFilters,
  actor?: ActorContext,
): Promise<{
  allocationRows: AllocationResourceRow[];
  registeredTeamRows: RegisteredTeamRow[];
}> {
  const allocFilter = buildWhereParts('i.RecordedAt', filters);
  const allocClauses = ['i.IsDeleted = 0', ...allocFilter.clauses];
  const allocParams: SqlParam[] = [...allocFilter.params];

  // Current availability is a snapshot of the authorised roster. Historical
  // filters belong only to the period metrics, even for a still-open incident.
  const teamClauses = ['u.IsDeleted = 0', 'u.AccAval = 1', "ui.UserType = 'Emergency_Team'"];
  const teamParams: SqlParam[] = [];

  if (actor?.role === 'Government_Officer') {
    if (actor.authorityTypeId === undefined) {
      throw new HttpError(403, 'Government officer account has no verified authority membership.');
    }
    allocClauses.push('officer_ui.AuthorityTypeID = ?');
    allocParams.push(actor.authorityTypeId);
    teamClauses.push('ui.AuthorityTypeID = ?');
    teamParams.push(actor.authorityTypeId);
  }

  const [rawAllocations, rawRegisteredTeams] = await Promise.all([
    executeReadQuery<AllocationResourceRow[]>(
      `SELECT
         ia.AL_ID,
         ia.IN_ID,
         ia.AllocationStatus,
         DATE_FORMAT(ia.AddedAt, '%Y-%m-%dT%H:%i:%sZ') AS AllocationAddedAt,
         officer_ui.AuthorityTypeID,
         COALESCE(at.AuthorityName, 'Unassigned Authority') AS AuthorityName,
         ta.TA_ID,
         ta.AllocatedTo,
         TRIM(CONCAT_WS(' ', team_ui.F_Name, team_ui.M_Name, team_ui.L_Name)) AS ResponderName,
         team_u.Username AS ResponderUsername,
         DATE_FORMAT(ta.AddedAt, '%Y-%m-%dT%H:%i:%sZ') AS TeamAddedAt,
         tst.StatusName AS TeamStatusName,
         EXISTS (
           SELECT 1 FROM team_allocation_status_history prior_event
           INNER JOIN status_types prior_type ON prior_type.ST_ID = prior_event.ST_ID
           WHERE prior_event.TA_ID = ta.TA_ID
             AND (
               (prior_type.StatusScope = 'Authorities' AND LOWER(prior_type.StatusName) = 'dispatched')
               OR (prior_type.StatusScope = 'Team' AND LOWER(prior_type.StatusName)
                 IN ('en route', 'on scene', 'in progress', 'resolved', 'completed'))
             )
         ) AS HadDeployment,
         inc_st.StatusName AS IncidentStatusName,
         (
           SELECT DATE_FORMAT(MIN(tsh.ChangedAt), '%Y-%m-%dT%H:%i:%sZ')
           FROM team_allocation_status_history tsh
           INNER JOIN status_types st_done ON tsh.ST_ID = st_done.ST_ID
           WHERE tsh.TA_ID = ta.TA_ID
             AND LOWER(st_done.StatusName) IN ('resolved', 'closed', 'completed')
         ) AS TeamCompletedAt,
         (
           SELECT DATE_FORMAT(MIN(ish.EffectedAt), '%Y-%m-%dT%H:%i:%sZ')
           FROM incident_status ish
           INNER JOIN status_types st_inc_done ON ish.ST_ID = st_inc_done.ST_ID
           WHERE ish.IN_ID = i.IN_ID
             AND LOWER(st_inc_done.StatusName) IN ('resolved', 'closed', 'completed')
         ) AS IncidentResolvedAt,
         (
           SELECT GROUP_CONCAT(DISTINCT da.AreaName ORDER BY da.AreaName SEPARATOR ', ')
           FROM disaster_areas da
           WHERE da.DI_ID = di.DI_ID
         ) AS RegionNames
       FROM incident_allocation ia
       INNER JOIN incidents i ON ia.IN_ID = i.IN_ID
       INNER JOIN disaster_types dt ON i.DT_ID = dt.DT_ID
       INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
       INNER JOIN status_types inc_st ON i.StatusID = inc_st.ST_ID
       LEFT JOIN disaster_incidents di ON i.IN_ID = di.IN_ID
       LEFT JOIN user_info officer_ui ON ia.U_ID = officer_ui.U_ID
       LEFT JOIN authority_types at ON officer_ui.AuthorityTypeID = at.AT_ID
       LEFT JOIN team_allocation ta ON ia.AL_ID = ta.AL_ID
       LEFT JOIN user_info team_ui ON ta.AllocatedTo = team_ui.U_ID
       LEFT JOIN users team_u ON ta.AllocatedTo = team_u.U_ID
       LEFT JOIN status_types tst ON ta.CurrentStatusID = tst.ST_ID
       WHERE ${allocClauses.join(' AND ')}
       ORDER BY ia.AddedAt DESC, ta.AddedAt DESC`,
      allocParams,
    ),
    executeReadQuery<RegisteredTeamRow[]>(
      `SELECT
         u.U_ID,
         TRIM(CONCAT_WS(' ', ui.F_Name, ui.M_Name, ui.L_Name)) AS ResponderName,
         u.Username,
         EXISTS (
           SELECT 1
           FROM team_allocation live_ta
           JOIN incident_allocation live_ia ON live_ia.AL_ID = live_ta.AL_ID
           JOIN incidents live_i ON live_i.IN_ID = live_ia.IN_ID
           JOIN status_types live_team ON live_team.ST_ID = live_ta.CurrentStatusID
           JOIN status_types live_inc ON live_inc.ST_ID = live_i.StatusID
           JOIN user_info live_owner ON live_owner.U_ID = live_ia.U_ID
           WHERE live_ta.AllocatedTo = u.U_ID
             ${actor?.role === 'Government_Officer' ? 'AND live_owner.AuthorityTypeID = ui.AuthorityTypeID' : ''}
             AND live_i.IsDeleted = 0
             AND live_ia.AllocationStatus NOT IN ('Released', 'Cancelled')
             AND LOWER(live_team.StatusName) NOT IN ('completed','resolved','closed','released','cancelled','rejected')
             AND LOWER(live_inc.StatusName) NOT IN ('completed','resolved','closed','released','cancelled','rejected')
         ) AS ActiveNow,
         ui.AuthorityTypeID,
         COALESCE(at.AuthorityName, 'Unassigned Authority') AS AuthorityName
       FROM users u
       INNER JOIN user_info ui ON u.U_ID = ui.U_ID
       LEFT JOIN authority_types at ON ui.AuthorityTypeID = at.AT_ID
       WHERE ${teamClauses.join(' AND ')}
       ORDER BY AuthorityName ASC, ResponderName ASC`,
      teamParams,
    ),
  ]);

  const allocationRows = (rawAllocations ?? []).filter((row) =>
    matchesRegion(row.RegionNames, filters.region),
  );
  const registeredTeamRows = rawRegisteredTeams ?? [];

  return { allocationRows, registeredTeamRows };
}

function buildResourceUtilisationReport(
  allocationRows: AllocationResourceRow[],
  registeredTeamRows: RegisteredTeamRow[],
): ResourceUtilisationReport {
  const authorityMap = new Map<
    string,
    {
      authorityTypeId: number | null;
      authorityName: string;
      registeredTeamIds: Set<number>;
      deployedTeamIds: Set<number>;
      currentlyDeployedTeamIds: Set<number>;
      allocationIds: Set<number>;
      activeAllocationIds: Set<number>;
      dispatchCount: number;
      activeDispatches: number;
      completedDispatches: number;
      releasedDispatches: number;
    }
  >();

  const ensureAuthority = (authorityTypeId: number | null, authorityName: string): NonNullable<ReturnType<typeof authorityMap.get>> => {
    const key = authorityTypeId !== null ? `id:${authorityTypeId}` : `name:${authorityName}`;
    let entry = authorityMap.get(key);
    if (!entry) {
      entry = {
        authorityTypeId,
        authorityName: authorityName || 'Unassigned Authority',
        registeredTeamIds: new Set<number>(),
        deployedTeamIds: new Set<number>(),
        currentlyDeployedTeamIds: new Set<number>(),
        allocationIds: new Set<number>(),
        activeAllocationIds: new Set<number>(),
        dispatchCount: 0,
        activeDispatches: 0,
        completedDispatches: 0,
        releasedDispatches: 0,
      };
      authorityMap.set(key, entry);
    }
    return entry;
  };

  const teamMap = new Map<
    number,
    {
      responderUserId: number;
      responderName: string;
      authorityName: string;
      totalAssignments: number;
      activeAssignments: number;
      completedAssignments: number;
      releasedAssignments: number;
      latestStatus: string | null;
      handlingMinutes: Array<number | null>;
    }
  >();

  const currentlyDeployedTeamIds = new Set<number>();
  for (const reg of registeredTeamRows) {
    const userId = Number(reg.U_ID);
    const authorityId = reg.AuthorityTypeID !== null ? Number(reg.AuthorityTypeID) : null;
    const authorityName = reg.AuthorityName || 'Unassigned Authority';
    const responderName = (reg.ResponderName && reg.ResponderName.trim()) || reg.Username || `Team #${userId}`;

    const authEntry = ensureAuthority(authorityId, authorityName);
    authEntry.registeredTeamIds.add(userId);
    if (Number(reg.ActiveNow) === 1) {
      currentlyDeployedTeamIds.add(userId);
      authEntry.currentlyDeployedTeamIds.add(userId);
    }

    if (!teamMap.has(userId)) {
      teamMap.set(userId, {
        responderUserId: userId,
        responderName,
        authorityName,
        totalAssignments: 0,
        activeAssignments: 0,
        completedAssignments: 0,
        releasedAssignments: 0,
        latestStatus: null,
        handlingMinutes: [],
      });
    }
  }

  const seenAllocations = new Map<number, boolean>();
  const seenDispatches = new Set<number>();
  const deployedTeamIds = new Set<number>();

  let totalDispatches = 0;
  let activeDispatches = 0;
  let completedDispatches = 0;
  let releasedDispatches = 0;

  for (const row of allocationRows) {
    const allocationId = Number(row.AL_ID);
    const authorityId = row.AuthorityTypeID !== null ? Number(row.AuthorityTypeID) : null;
    const authorityName = row.AuthorityName || 'Unassigned Authority';
    const authEntry = ensureAuthority(authorityId, authorityName);

    const allocStatusKey = (row.AllocationStatus || '').trim().toLowerCase();
    const incidentClosed = CLOSED_STATUSES.has((row.IncidentStatusName || '').trim().toLowerCase());
    const allocationActive = !CLOSED_ALLOCATION_STATUSES.has(allocStatusKey) && !incidentClosed;

    if (!seenAllocations.has(allocationId)) {
      seenAllocations.set(allocationId, allocationActive);
      authEntry.allocationIds.add(allocationId);
      if (allocationActive) {
        authEntry.activeAllocationIds.add(allocationId);
      }
    }

    if (row.TA_ID !== null && row.AllocatedTo !== null) {
      const dispatchId = Number(row.TA_ID);
      if (seenDispatches.has(dispatchId)) {
        continue;
      }
      seenDispatches.add(dispatchId);

      const responderId = Number(row.AllocatedTo);
      const responderName =
        (row.ResponderName && row.ResponderName.trim()) ||
        row.ResponderUsername ||
        `Team #${responderId}`;
      const teamStatus = row.TeamStatusName || 'Dispatched';
      const teamStatusKey = teamStatus.trim().toLowerCase();

      const isReleasedOrCancelled =
        RELEASED_OR_CANCELLED_STATUSES.has(teamStatusKey) ||
        RELEASED_OR_CANCELLED_STATUSES.has(allocStatusKey);
      const isCompleted =
        !isReleasedOrCancelled && (CLOSED_STATUSES.has(teamStatusKey) || incidentClosed);

      // Keep recorded deployments in the historical count after release.
      // A release without dispatch or field history is insufficient evidence.
      const releasedAfterDeployment =
        (allocStatusKey === 'released' || teamStatusKey === 'released') &&
        !['cancelled', 'rejected'].includes(allocStatusKey) &&
        !['cancelled', 'rejected'].includes(teamStatusKey) &&
        Number(row.HadDeployment) === 1;
      if (!isReleasedOrCancelled || releasedAfterDeployment) {
        deployedTeamIds.add(responderId);
        authEntry.deployedTeamIds.add(responderId);
      }

      authEntry.dispatchCount += 1;
      totalDispatches += 1;

      if (isReleasedOrCancelled) {
        authEntry.releasedDispatches += 1;
        releasedDispatches += 1;
      } else if (isCompleted) {
        authEntry.completedDispatches += 1;
        completedDispatches += 1;
      } else {
        authEntry.activeDispatches += 1;
        activeDispatches += 1;
      }

      let teamEntry = teamMap.get(responderId);
      if (!teamEntry) {
        teamEntry = {
          responderUserId: responderId,
          responderName,
          authorityName,
          totalAssignments: 0,
          activeAssignments: 0,
          completedAssignments: 0,
          releasedAssignments: 0,
          latestStatus: null,
          handlingMinutes: [],
        };
        teamMap.set(responderId, teamEntry);
      }

      teamEntry.totalAssignments += 1;
      if (isReleasedOrCancelled) {
        teamEntry.releasedAssignments += 1;
      } else if (isCompleted) {
        teamEntry.completedAssignments += 1;
      } else {
        teamEntry.activeAssignments += 1;
      }
      if (!teamEntry.latestStatus) {
        teamEntry.latestStatus = isReleasedOrCancelled && RELEASED_OR_CANCELLED_STATUSES.has(allocStatusKey)
          ? row.AllocationStatus
          : teamStatus;
      }

      if (!isReleasedOrCancelled) {
        const startIso = toIsoString(row.TeamAddedAt);
        const endIso = toIsoString(row.TeamCompletedAt) ?? toIsoString(row.IncidentResolvedAt);
        teamEntry.handlingMinutes.push(minutesBetween(startIso, endIso));
      }
    }
  }

  const byAuthority: AuthorityResourceItem[] = Array.from(authorityMap.values())
    .map((entry) => {
      const registeredTeams = entry.registeredTeamIds.size;
      const deployed = entry.deployedTeamIds.size;
      const currentlyDeployed = entry.currentlyDeployedTeamIds.size;
      const denominator = Math.max(registeredTeams, deployed, currentlyDeployed);
      const utilisationRatePercent =
        denominator > 0 ? Math.min(100, Math.round((deployed / denominator) * 1000) / 10) : 0;
      const activeUtilisationRatePercent =
        registeredTeams > 0
          ? Math.round((currentlyDeployed / registeredTeams) * 1000) / 10
          : 0;

      return {
        authorityTypeId: entry.authorityTypeId,
        authorityName: entry.authorityName,
        registeredTeams,
        deployedTeams: deployed,
        currentlyDeployedTeams: currentlyDeployed,
        availableTeams: Math.max(0, registeredTeams - currentlyDeployed),
        allocationCount: entry.allocationIds.size,
        activeAllocations: entry.activeAllocationIds.size,
        dispatchCount: entry.dispatchCount,
        activeDispatches: entry.activeDispatches,
        completedDispatches: entry.completedDispatches,
        releasedDispatches: entry.releasedDispatches,
        utilisationRatePercent,
        activeUtilisationRatePercent,
      };
    })
    .sort(
      (a, b) =>
        b.dispatchCount - a.dispatchCount ||
        b.allocationCount - a.allocationCount ||
        a.authorityName.localeCompare(b.authorityName),
    );

  const teams: TeamUtilisationItem[] = Array.from(teamMap.values())
    .map((entry) => ({
      responderUserId: entry.responderUserId,
      responderName: entry.responderName,
      authorityName: entry.authorityName,
      totalAssignments: entry.totalAssignments,
      activeAssignments: entry.activeAssignments,
      completedAssignments: entry.completedAssignments,
      releasedAssignments: entry.releasedAssignments,
      latestStatus: entry.latestStatus ?? 'Standby',
      avgHandlingMinutes: averageOrNull(entry.handlingMinutes),
    }))
    .sort(
      (a, b) =>
        b.activeAssignments - a.activeAssignments ||
        b.totalAssignments - a.totalAssignments ||
        a.responderName.localeCompare(b.responderName),
    );

  const totalRegisteredTeams = registeredTeamRows.length;
  const deployedTeams = deployedTeamIds.size;
  const currentlyDeployedTeams = currentlyDeployedTeamIds.size;
  const totalPool = Math.max(totalRegisteredTeams, deployedTeams, currentlyDeployedTeams);
  const utilisationRatePercent =
    totalPool > 0 ? Math.min(100, Math.round((deployedTeams / totalPool) * 1000) / 10) : 0;
  const activeUtilisationRatePercent =
    totalRegisteredTeams > 0
      ? Math.round((currentlyDeployedTeams / totalRegisteredTeams) * 1000) / 10
      : 0;
  const activeAllocations = Array.from(seenAllocations.values()).filter(Boolean).length;

  return {
    totalRegisteredTeams,
    deployedTeams,
    currentlyDeployedTeams,
    availableTeams: Math.max(0, totalRegisteredTeams - currentlyDeployedTeams),
    idleTeams: Math.max(0, totalRegisteredTeams - deployedTeams),
    utilisationRatePercent,
    activeUtilisationRatePercent,
    totalAllocations: seenAllocations.size,
    activeAllocations,
    totalDispatches,
    activeDispatches,
    completedDispatches,
    releasedDispatches,
    byAuthority,
    teams,
  };
}

export async function getAnalyticsDashboard(
  filters: ReportFilters,
  actor?: ActorContext,
): Promise<AnalyticsDashboardResponse> {
  const { disasterRows, incidentRows } = await fetchRawData(filters, actor);
  const { allocationRows, registeredTeamRows } = await fetchResourceRawData(filters, actor);

  const disasters = buildDisasterRecords(disasterRows);
  const incidents = buildIncidentRecords(incidentRows);
  const byCategory = buildCategoryBreakdown(disasterRows, incidents);
  const bySeverity = buildSeverityBreakdown(disasterRows, incidentRows);
  const trends = buildTrends(disasters, incidents);
  const responseTimes = buildResponseTimeReport(incidents);
  const regions = buildRegionReport(disasterRows, incidentRows, filters.region);
  const resources = buildResourceUtilisationReport(allocationRows, registeredTeamRows);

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
    resources,
    disasters,
    filterOptions: {
      categories,
      severities,
      regions: regionList,
    },
  };
}
