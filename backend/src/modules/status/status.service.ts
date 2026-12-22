import type mysql from 'mysql2/promise';
import { executeReadQuery } from '../../config/db';
import { HttpError } from '../../utils/httpError';

export type StatusScope = 'Administrator' | 'Authorities' | 'Team';

export interface StatusTypeItem {
  id: number;
  name: string;
  scope: StatusScope;
  isActive: boolean;
}

export interface Coordinates {
  longitude: number;
  latitude: number;
}

export interface DerivedStatusResult {
  displayStatus: string;
  source: 'derived' | 'direct';
  eligibleForClosure: boolean;
}

export interface DisasterIncidentSummary {
  incidentId: number;
  name: string;
  status: string;
  severityLevel: string;
  severityColor: string | null;
  recordedAt: string;
}

export interface DisasterStatusOverview {
  disasterId: number;
  disasterName: string;
  description: string | null;
  disasterType: string;
  severityLevel: string;
  severityNo: number;
  severityColor: string | null;
  location: Coordinates | null;
  eventCreatedAt: string;
  directStatus: string | null;
  displayStatus: string;
  statusSource: 'derived' | 'direct';
  eligibleForClosure: boolean;
  linkedIncidentCount: number;
}

export interface DisasterStatusDetail extends DisasterStatusOverview {
  incidents: DisasterIncidentSummary[];
}

export interface IncidentHistoryItem {
  historyId: number;
  statusName: string;
  statusScope: StatusScope;
  previousStatus: string | null;
  effectedAt: string;
  changedByUserId: number;
  changedByName: string | null;
}

export interface IncidentAllocationItem {
  teamAllocationId: number;
  allocationId: number;
  allocationStatus: string;
  allocatedToUserId: number;
  responderName: string | null;
  currentTeamStatus: string;
  addedAt: string;
}

export interface IncidentProgressDetail {
  incidentId: number;
  name: string;
  description: string | null;
  disasterType: string;
  severityLevel: string;
  severityNo: number;
  severityColor: string | null;
  currentStatus: string;
  location: Coordinates | null;
  recordedAt: string;
  viewedAt: string | null;
  linkedDisaster: {
    disasterId: number;
    disasterName: string;
  } | null;
  allocations: IncidentAllocationItem[];
  history: IncidentHistoryItem[];
}

export interface ResponderAssignmentItem {
  teamAllocationId: number;
  allocationId: number;
  incidentId: number;
  incidentName: string;
  description: string | null;
  disasterType: string;
  severityLevel: string;
  severityNo: number;
  severityColor: string | null;
  allocationStatus: string;
  currentTeamStatus: string;
  incidentStatus: string;
  location: Coordinates | null;
  recordedAt: string;
  assignedAt: string;
}

interface StatusTypeRow extends mysql.RowDataPacket {
  ST_ID: number;
  StatusName: string;
  StatusScope: StatusScope;
  IsActive: number;
}

interface DisasterRow extends mysql.RowDataPacket {
  DI_ID: number;
  DisasterName: string;
  Description: string | null;
  EventCreatedAt: Date | string;
  TypeName: string;
  Level_Name: string;
  Level_No: number;
  Color: string | null;
  DirectStatusName: string | null;
  Longitude: number | null;
  Latitude: number | null;
}

interface DisasterIncidentRow extends mysql.RowDataPacket {
  DI_ID: number;
  IN_ID: number;
  IncidentName: string;
  StatusName: string;
  Level_Name: string;
  Color: string | null;
  RecordedAt: Date | string;
}

interface IncidentDetailRow extends mysql.RowDataPacket {
  IN_ID: number;
  Name: string;
  Description: string | null;
  RecordedAt: Date | string;
  ViewedAt: Date | string | null;
  TypeName: string;
  Level_Name: string;
  Level_No: number;
  Color: string | null;
  CurrentStatusName: string;
  DI_ID: number | null;
  DisasterName: string | null;
  Longitude: number | null;
  Latitude: number | null;
}

interface IncidentHistoryRow extends mysql.RowDataPacket {
  ISH_ID: number;
  StatusName: string;
  StatusScope: StatusScope;
  EffectedAt: Date | string;
  ChangedBy: number;
  ChangedByName: string | null;
}

interface IncidentAllocationRow extends mysql.RowDataPacket {
  TA_ID: number;
  AL_ID: number;
  AllocationStatus: string;
  AllocatedTo: number;
  ResponderName: string | null;
  CurrentStatusName: string;
  AddedAt: Date | string;
}

interface ResponderAssignmentRow extends mysql.RowDataPacket {
  TA_ID: number;
  AL_ID: number;
  IN_ID: number;
  IncidentName: string;
  Description: string | null;
  RecordedAt: Date | string;
  TypeName: string;
  Level_Name: string;
  Level_No: number;
  Color: string | null;
  AllocationStatus: string;
  CurrentTeamStatus: string;
  IncidentStatus: string;
  Longitude: number | null;
  Latitude: number | null;
  AddedAt: Date | string;
}

const CLOSED_STATUS_NAMES = new Set(['closed', 'resolved', 'completed', 'cancelled', 'rejected']);

const STATUS_PRIORITY_ORDER = [
  'critical',
  'escalated',
  'active',
  'in progress',
  'in_progress',
  'on scene',
  'on_scene',
  'responding',
  'dispatched',
  'en route',
  'en_route',
  'assigned',
  'verified',
  'reported',
  'pending',
  'open',
];

function formatDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function toCoordinates(longitude: number | null, latitude: number | null): Coordinates | null {
  if (longitude === null || latitude === null) {
    return null;
  }
  return { longitude: Number(longitude), latitude: Number(latitude) };
}

function cleanName(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function deriveDisasterStatus(
  directStatusName: string | null,
  incidentStatusNames: string[],
): DerivedStatusResult {
  if (incidentStatusNames.length === 0) {
    return {
      displayStatus: directStatusName ?? 'Unassigned',
      source: 'direct',
      eligibleForClosure: false,
    };
  }

  const normalized = incidentStatusNames.map((name) => ({
    raw: name,
    key: name.trim().toLowerCase(),
  }));

  const activeStatuses = normalized.filter((item) => !CLOSED_STATUS_NAMES.has(item.key));

  if (activeStatuses.length === 0) {
    return {
      displayStatus: 'Eligible for Closure',
      source: 'derived',
      eligibleForClosure: true,
    };
  }

  for (const priorityKey of STATUS_PRIORITY_ORDER) {
    const match = activeStatuses.find((item) => item.key === priorityKey);
    if (match) {
      return {
        displayStatus: match.raw,
        source: 'derived',
        eligibleForClosure: false,
      };
    }
  }

  return {
    displayStatus: activeStatuses[0]?.raw ?? directStatusName ?? 'Unassigned',
    source: 'derived',
    eligibleForClosure: false,
  };
}

export async function listStatusTypes(scope?: StatusScope): Promise<StatusTypeItem[]> {
  const sql = scope
    ? `SELECT ST_ID, StatusName, StatusScope, IsActive
       FROM status_types
       WHERE IsActive = 1 AND StatusScope = ?
       ORDER BY StatusScope ASC, StatusName ASC`
    : `SELECT ST_ID, StatusName, StatusScope, IsActive
       FROM status_types
       WHERE IsActive = 1
       ORDER BY StatusScope ASC, StatusName ASC`;

  const rows = await executeReadQuery<StatusTypeRow[]>(sql, scope ? [scope] : []);

  return rows.map((row) => ({
    id: Number(row.ST_ID),
    name: row.StatusName,
    scope: row.StatusScope,
    isActive: row.IsActive === 1,
  }));
}

export async function listDisasterStatuses(): Promise<DisasterStatusOverview[]> {
  const disasters = await executeReadQuery<DisasterRow[]>(
    `SELECT
       d.DI_ID,
       d.DisasterName,
       d.Description,
       d.EventCreatedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       st.StatusName AS DirectStatusName,
       ST_X(d.Location) AS Longitude,
       ST_Y(d.Location) AS Latitude
     FROM disasters d
     INNER JOIN disaster_types dt ON d.DT_ID = dt.DT_ID
     INNER JOIN severity_levels sl ON d.SL_ID = sl.SL_ID
     LEFT JOIN status_types st ON d.StatusID = st.ST_ID
     ORDER BY d.EventCreatedAt DESC`,
  );

  if (disasters.length === 0) {
    return [];
  }

  const linkedIncidents = await executeReadQuery<DisasterIncidentRow[]>(
    `SELECT
       di.DI_ID,
       i.IN_ID,
       i.Name AS IncidentName,
       st.StatusName,
       sl.Level_Name,
       sl.Color,
       i.RecordedAt
     FROM disaster_incidents di
     INNER JOIN incidents i ON di.IN_ID = i.IN_ID
     INNER JOIN status_types st ON i.StatusID = st.ST_ID
     INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
     WHERE i.IsDeleted = 0
     ORDER BY i.RecordedAt DESC`,
  );

  const statusesByDisaster = new Map<number, string[]>();
  for (const incident of linkedIncidents) {
    const disasterId = Number(incident.DI_ID);
    const list = statusesByDisaster.get(disasterId) ?? [];
    list.push(incident.StatusName);
    statusesByDisaster.set(disasterId, list);
  }

  return disasters.map((disaster) => {
    const disasterId = Number(disaster.DI_ID);
    const incidentStatuses = statusesByDisaster.get(disasterId) ?? [];
    const derived = deriveDisasterStatus(disaster.DirectStatusName, incidentStatuses);

    return {
      disasterId,
      disasterName: disaster.DisasterName,
      description: disaster.Description,
      disasterType: disaster.TypeName,
      severityLevel: disaster.Level_Name,
      severityNo: Number(disaster.Level_No),
      severityColor: disaster.Color,
      location: toCoordinates(disaster.Longitude, disaster.Latitude),
      eventCreatedAt: formatDate(disaster.EventCreatedAt),
      directStatus: disaster.DirectStatusName,
      displayStatus: derived.displayStatus,
      statusSource: derived.source,
      eligibleForClosure: derived.eligibleForClosure,
      linkedIncidentCount: incidentStatuses.length,
    };
  });
}

export async function getDisasterStatusById(disasterId: number): Promise<DisasterStatusDetail> {
  const rows = await executeReadQuery<DisasterRow[]>(
    `SELECT
       d.DI_ID,
       d.DisasterName,
       d.Description,
       d.EventCreatedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       st.StatusName AS DirectStatusName,
       ST_X(d.Location) AS Longitude,
       ST_Y(d.Location) AS Latitude
     FROM disasters d
     INNER JOIN disaster_types dt ON d.DT_ID = dt.DT_ID
     INNER JOIN severity_levels sl ON d.SL_ID = sl.SL_ID
     LEFT JOIN status_types st ON d.StatusID = st.ST_ID
     WHERE d.DI_ID = ?`,
    [disasterId],
  );

  const disaster = rows[0];
  if (!disaster) {
    throw new HttpError(404, `Disaster ${disasterId} not found.`);
  }

  const incidentRows = await executeReadQuery<DisasterIncidentRow[]>(
    `SELECT
       di.DI_ID,
       i.IN_ID,
       i.Name AS IncidentName,
       st.StatusName,
       sl.Level_Name,
       sl.Color,
       i.RecordedAt
     FROM disaster_incidents di
     INNER JOIN incidents i ON di.IN_ID = i.IN_ID
     INNER JOIN status_types st ON i.StatusID = st.ST_ID
     INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
     WHERE di.DI_ID = ? AND i.IsDeleted = 0
     ORDER BY i.RecordedAt DESC`,
    [disasterId],
  );

  const derived = deriveDisasterStatus(
    disaster.DirectStatusName,
    incidentRows.map((row) => row.StatusName),
  );

  return {
    disasterId: Number(disaster.DI_ID),
    disasterName: disaster.DisasterName,
    description: disaster.Description,
    disasterType: disaster.TypeName,
    severityLevel: disaster.Level_Name,
    severityNo: Number(disaster.Level_No),
    severityColor: disaster.Color,
    location: toCoordinates(disaster.Longitude, disaster.Latitude),
    eventCreatedAt: formatDate(disaster.EventCreatedAt),
    directStatus: disaster.DirectStatusName,
    displayStatus: derived.displayStatus,
    statusSource: derived.source,
    eligibleForClosure: derived.eligibleForClosure,
    linkedIncidentCount: incidentRows.length,
    incidents: incidentRows.map((row) => ({
      incidentId: Number(row.IN_ID),
      name: row.IncidentName,
      status: row.StatusName,
      severityLevel: row.Level_Name,
      severityColor: row.Color,
      recordedAt: formatDate(row.RecordedAt),
    })),
  };
}

async function getIncidentStatusHistory(incidentId: number): Promise<IncidentHistoryItem[]> {
  const rows = await executeReadQuery<IncidentHistoryRow[]>(
    `SELECT
       ist.ISH_ID,
       st.StatusName,
       st.StatusScope,
       ist.EffectedAt,
       ist.ChangedBy,
       TRIM(CONCAT_WS(' ', ui.F_Name, ui.M_Name, ui.L_Name)) AS ChangedByName
     FROM incident_status ist
     INNER JOIN status_types st ON ist.ST_ID = st.ST_ID
     LEFT JOIN user_info ui ON ist.ChangedBy = ui.U_ID
     WHERE ist.IN_ID = ?
     ORDER BY ist.EffectedAt ASC, ist.ISH_ID ASC`,
    [incidentId],
  );

  return rows.map((row, index) => ({
    historyId: Number(row.ISH_ID),
    statusName: row.StatusName,
    statusScope: row.StatusScope,
    previousStatus: index === 0 ? null : (rows[index - 1]?.StatusName ?? null),
    effectedAt: formatDate(row.EffectedAt),
    changedByUserId: Number(row.ChangedBy),
    changedByName: cleanName(row.ChangedByName),
  }));
}

export async function getIncidentProgressById(incidentId: number): Promise<IncidentProgressDetail> {
  const rows = await executeReadQuery<IncidentDetailRow[]>(
    `SELECT
       i.IN_ID,
       i.Name,
       i.Description,
       i.RecordedAt,
       i.ViewedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       st.StatusName AS CurrentStatusName,
       di.DI_ID,
       d.DisasterName,
       ST_X(i.Location) AS Longitude,
       ST_Y(i.Location) AS Latitude
     FROM incidents i
     INNER JOIN disaster_types dt ON i.DT_ID = dt.DT_ID
     INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
     INNER JOIN status_types st ON i.StatusID = st.ST_ID
     LEFT JOIN disaster_incidents di ON i.IN_ID = di.IN_ID
     LEFT JOIN disasters d ON di.DI_ID = d.DI_ID
     WHERE i.IN_ID = ? AND i.IsDeleted = 0`,
    [incidentId],
  );

  const incident = rows[0];
  if (!incident) {
    throw new HttpError(404, `Incident ${incidentId} not found.`);
  }

  const [allocations, history] = await Promise.all([
    executeReadQuery<IncidentAllocationRow[]>(
      `SELECT
         ta.TA_ID,
         ia.AL_ID,
         ia.AllocationStatus,
         ta.AllocatedTo,
         TRIM(CONCAT_WS(' ', ui.F_Name, ui.M_Name, ui.L_Name)) AS ResponderName,
         st.StatusName AS CurrentStatusName,
         ta.AddedAt
       FROM incident_allocation ia
       INNER JOIN team_allocation ta ON ia.AL_ID = ta.AL_ID
       INNER JOIN status_types st ON ta.CurrentStatusID = st.ST_ID
       LEFT JOIN user_info ui ON ta.AllocatedTo = ui.U_ID
       WHERE ia.IN_ID = ?
       ORDER BY ta.AddedAt DESC`,
      [incidentId],
    ),
    getIncidentStatusHistory(incidentId),
  ]);

  return {
    incidentId: Number(incident.IN_ID),
    name: incident.Name,
    description: incident.Description,
    disasterType: incident.TypeName,
    severityLevel: incident.Level_Name,
    severityNo: Number(incident.Level_No),
    severityColor: incident.Color,
    currentStatus: incident.CurrentStatusName,
    location: toCoordinates(incident.Longitude, incident.Latitude),
    recordedAt: formatDate(incident.RecordedAt),
    viewedAt: incident.ViewedAt ? formatDate(incident.ViewedAt) : null,
    linkedDisaster:
      incident.DI_ID !== null && incident.DisasterName !== null
        ? {
            disasterId: Number(incident.DI_ID),
            disasterName: incident.DisasterName,
          }
        : null,
    allocations: allocations.map((row) => ({
      teamAllocationId: Number(row.TA_ID),
      allocationId: Number(row.AL_ID),
      allocationStatus: row.AllocationStatus,
      allocatedToUserId: Number(row.AllocatedTo),
      responderName: cleanName(row.ResponderName),
      currentTeamStatus: row.CurrentStatusName,
      addedAt: formatDate(row.AddedAt),
    })),
    history,
  };
}

export async function listResponderAssignments(userId: number): Promise<ResponderAssignmentItem[]> {
  const rows = await executeReadQuery<ResponderAssignmentRow[]>(
    `SELECT
       ta.TA_ID,
       ia.AL_ID,
       i.IN_ID,
       i.Name AS IncidentName,
       i.Description,
       i.RecordedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       ia.AllocationStatus,
       tst.StatusName AS CurrentTeamStatus,
       ist.StatusName AS IncidentStatus,
       ST_X(i.Location) AS Longitude,
       ST_Y(i.Location) AS Latitude,
       ta.AddedAt
     FROM team_allocation ta
     INNER JOIN incident_allocation ia ON ta.AL_ID = ia.AL_ID
     INNER JOIN incidents i ON ia.IN_ID = i.IN_ID
     INNER JOIN disaster_types dt ON i.DT_ID = dt.DT_ID
     INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
     INNER JOIN status_types tst ON ta.CurrentStatusID = tst.ST_ID
     INNER JOIN status_types ist ON i.StatusID = ist.ST_ID
     WHERE ta.AllocatedTo = ? AND i.IsDeleted = 0
     ORDER BY ta.AddedAt DESC`,
    [userId],
  );

  return rows.map((row) => ({
    teamAllocationId: Number(row.TA_ID),
    allocationId: Number(row.AL_ID),
    incidentId: Number(row.IN_ID),
    incidentName: row.IncidentName,
    description: row.Description,
    disasterType: row.TypeName,
    severityLevel: row.Level_Name,
    severityNo: Number(row.Level_No),
    severityColor: row.Color,
    allocationStatus: row.AllocationStatus,
    currentTeamStatus: row.CurrentTeamStatus,
    incidentStatus: row.IncidentStatus,
    location: toCoordinates(row.Longitude, row.Latitude),
    recordedAt: formatDate(row.RecordedAt),
    assignedAt: formatDate(row.AddedAt),
  }));
}