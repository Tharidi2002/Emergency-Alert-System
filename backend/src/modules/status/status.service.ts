import type mysql from 'mysql2/promise';
import {
  executeReadQuery,
  executeWriteQuery,
  runInTransaction,
  type SqlParam,
  type TransactionExecutor,
} from '../../config/db';
import type { ActorContext } from '../../middlewares/roleContext';
import { HttpError } from '../../utils/httpError';
import type {
  AllocationStatusValue,
  AuthorityAllocationItem,
  Coordinates,
  DerivedStatusResult,
  DisasterFilterOptions,
  DisasterHistoryItem,
  DisasterStatusDetail,
  DisasterStatusOverview,
  IncidentFilterOptions,
  IncidentHistoryItem,
  IncidentListItem,
  IncidentProgressDetail,
  ResponderAssignmentItem,
  StatusScope,
  StatusTypeItem,
  StatusUpdateResult,
  TeamStatusHistoryItem,
} from './status.types';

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
  DirectStatusId: number | null;
  DirectStatusName: string | null;
  Longitude: number | null;
  Latitude: number | null;
}

interface DisasterIncidentRow extends mysql.RowDataPacket {
  CanViewTimeline?: number;
  DI_ID: number;
  IN_ID: number;
  IncidentName: string;
  StatusName: string;
  Level_Name: string;
  Color: string | null;
  RecordedAt: Date | string;
}

interface DisasterHistoryRow extends mysql.RowDataPacket {
  DSH_ID: number;
  StatusName: string;
  StatusScope: StatusScope;
  EffectedAt: Date | string;
  ChangedBy: number;
  ChangedByName: string | null;
}

interface IncidentListRow extends mysql.RowDataPacket {
  IN_ID: number;
  Name: string;
  Description: string | null;
  RecordedAt: Date | string;
  TypeName: string;
  Level_Name: string;
  Level_No: number;
  Color: string | null;
  StatusID: number;
  CurrentStatusName: string;
  DI_ID: number | null;
  DisasterName: string | null;
  ParentDisasterStatusName?: string | null;
  Longitude: number | null;
  Latitude: number | null;
}

interface ReportAttachmentRow extends mysql.RowDataPacket {
  FileName: string;
  FileType: 'Image' | 'Video' | 'Other';
  MimeType: string | null;
  UploadStatus: 'Pending' | 'Uploaded' | 'Failed';
}

interface IncidentDetailRow extends IncidentListRow {
  RecordedBy: number;
  ViewedAt: Date | string | null;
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
  AllocationStatus: AllocationStatusValue;
  AllocatedTo: number;
  ResponderName: string | null;
  CurrentStatusID: number;
  CurrentStatusName: string;
  AddedAt: Date | string;
}

interface TeamStatusHistoryRow extends mysql.RowDataPacket {
  TSH_ID: number;
  TA_ID: number;
  StatusName: string;
  ChangedBy: number;
  ChangedByName: string | null;
  ChangedAt: Date | string;
  Notes: string | null;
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
  AllocationStatus: AllocationStatusValue;
  CurrentTeamStatusId: number;
  CurrentTeamStatus: string;
  IncidentStatusId: number;
  IncidentStatus: string;
  Longitude: number | null;
  Latitude: number | null;
  AddedAt: Date | string;
}

interface AuthorityAllocationRow extends mysql.RowDataPacket {
  AL_ID: number;
  IN_ID: number;
  IncidentName: string;
  TypeName: string;
  Level_Name: string;
  Color: string | null;
  IncidentStatus: string;
  AuthorityUserId: number;
  AuthorityOfficerName: string | null;
  AllocationStatus: AllocationStatusValue;
  AllocationAddedAt: Date | string;
  TA_ID: number | null;
  AllocatedTo: number | null;
  ResponderName: string | null;
  CurrentTeamStatusId: number | null;
  CurrentTeamStatus: string | null;
  TeamAddedAt: Date | string | null;
}

interface AllocationLookupRow extends mysql.RowDataPacket {
  IncidentStatusName?: string | null;
  ParentDisasterStatusName?: string | null;
  AL_ID: number;
  IN_ID: number;
  U_ID: number;
  AllocationStatus: AllocationStatusValue;
  OfficerAuthorityTypeId: number | null;
}

interface TeamAllocationLookupRow extends mysql.RowDataPacket {
  AllocationStatus?: string | null;
  ParentDisasterStatusName?: string | null;
  TA_ID: number;
  AL_ID: number;
  IN_ID: number;
  AllocatedTo: number;
  CurrentStatusID: number;
  CurrentStatusName: string;
  OfficerAuthorityTypeId: number | null;
  IncidentStatusName?: string | null;
}

interface ParentDisasterLookupRow extends mysql.RowDataPacket {
  DI_ID: number;
  DirectStatusName: string | null;
}

interface StatusNameRow extends mysql.RowDataPacket {
  StatusName: string;
}

const CLOSED_STATUS_NAMES = new Set(['closed', 'resolved', 'completed', 'cancelled', 'rejected']);
const INACTIVE_TEAM_STATUS_NAMES = new Set([
  'closed',
  'resolved',
  'completed',
  'cancelled',
  'rejected',
  'released',
]);
const DISASTER_CLOSURE_STATUS_NAMES = new Set(['closed', 'resolved', 'completed', 'cancelled']);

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
  'accepted',
  'under control',
  'contained',
  'stabilized',
  'monitoring',
  'verified',
  'under review',
  'pending verification',
  'reported',
  'incident recorded',
  'pending',
  'open',
  'standby',
];

// Match M01 for shared records. Read raw X/Y as longitude/latitude for both SRIDs.
// Project UTC DATETIME values as ISO text before mysql2 can apply the server's local zone.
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

export function isClosedStatusName(statusName: string): boolean {
  return CLOSED_STATUS_NAMES.has(statusName.trim().toLowerCase());
}

export function isDisasterClosureStatusName(statusName: string): boolean {
  return DISASTER_CLOSURE_STATUS_NAMES.has(statusName.trim().toLowerCase());
}

// Derives disaster status from linked incidents, or falls back to direct status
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
    if (directStatusName && isDisasterClosureStatusName(directStatusName)) {
      return {
        displayStatus: directStatusName,
        source: 'direct',
        eligibleForClosure: false,
      };
    }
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

async function resolveActiveStatusType(
  tx: TransactionExecutor,
  statusId: number,
  allowedScopes?: ReadonlyArray<StatusScope>,
): Promise<StatusTypeItem> {
  const rows = await tx.queryRead<StatusTypeRow[]>(
    `SELECT ST_ID, StatusName, StatusScope, IsActive
     FROM status_types
     WHERE ST_ID = ?`,
    [statusId],
  );
  const status = rows[0];
  if (!status || status.IsActive !== 1) {
    throw new HttpError(400, `Active status type ${statusId} was not found.`);
  }
  if (allowedScopes && !allowedScopes.includes(status.StatusScope)) {
    throw new HttpError(
      400,
      `Status "${status.StatusName}" has scope ${status.StatusScope}; expected ${allowedScopes.join(' or ')}.`,
    );
  }
  return {
    id: Number(status.ST_ID),
    name: status.StatusName,
    scope: status.StatusScope,
    isActive: status.IsActive === 1,
  };
}

export async function listStatusTypes(
  scope?: StatusScope,
  includeInactive = false,
): Promise<StatusTypeItem[]> {
  const conditions: string[] = [];
  const params: SqlParam[] = [];

  if (!includeInactive) {
    conditions.push('IsActive = 1');
  }
  if (scope) {
    conditions.push('StatusScope = ?');
    params.push(scope);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await executeReadQuery<StatusTypeRow[]>(
    `SELECT ST_ID, StatusName, StatusScope, IsActive
     FROM status_types
     ${whereClause}
     ORDER BY StatusScope ASC, StatusName ASC`,
    params,
  );

  return rows.map((row) => ({
    id: Number(row.ST_ID),
    name: row.StatusName,
    scope: row.StatusScope,
    isActive: row.IsActive === 1,
  }));
}

export async function createStatusType(input: {
  name: string;
  scope: StatusScope;
  isActive?: boolean;
}): Promise<StatusTypeItem> {
  const trimmedName = input.name.trim();
  const isActive = input.isActive ?? true;

  const existing = await executeReadQuery<StatusTypeRow[]>(
    `SELECT ST_ID, StatusName, StatusScope, IsActive
     FROM status_types
     WHERE StatusScope = ? AND LOWER(StatusName) = LOWER(?)`,
    [input.scope, trimmedName],
  );
  if (existing.length > 0) {
    throw new HttpError(
      409,
      `Status "${trimmedName}" already exists under scope ${input.scope}.`,
    );
  }

  const result = await executeWriteQuery(
    `INSERT INTO status_types (StatusName, StatusScope, IsActive)
     VALUES (?, ?, ?)`,
    [trimmedName, input.scope, isActive ? 1 : 0],
  );

  return {
    id: Number(result.insertId),
    name: trimmedName,
    scope: input.scope,
    isActive,
  };
}

export async function updateStatusTypeState(
  statusId: number,
  isActive: boolean,
): Promise<StatusTypeItem> {
  const existing = await executeReadQuery<StatusTypeRow[]>(
    `SELECT ST_ID, StatusName, StatusScope, IsActive
     FROM status_types
     WHERE ST_ID = ?`,
    [statusId],
  );
  const current = existing[0];
  if (!current) {
    throw new HttpError(404, `Status type ${statusId} not found.`);
  }

  await executeWriteQuery(
    `UPDATE status_types
     SET IsActive = ?
     WHERE ST_ID = ?`,
    [isActive ? 1 : 0, statusId],
  );

  return {
    id: Number(current.ST_ID),
    name: current.StatusName,
    scope: current.StatusScope,
    isActive,
  };
}

export async function listDisasterStatuses(
  filters: DisasterFilterOptions = {},
): Promise<DisasterStatusOverview[]> {
  const disasters = await executeReadQuery<DisasterRow[]>(
    `SELECT
       d.DI_ID,
       d.DisasterName,
       d.Description,
       DATE_FORMAT(d.EventCreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS EventCreatedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       d.StatusID AS DirectStatusId,
       st.StatusName AS DirectStatusName,
       ST_X(ST_SRID(d.Location, 0)) AS Longitude,
       ST_Y(ST_SRID(d.Location, 0)) AS Latitude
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
       DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS RecordedAt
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

  const mapped = disasters.map((disaster) => {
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
      directStatusId: disaster.DirectStatusId !== null ? Number(disaster.DirectStatusId) : null,
      directStatus: disaster.DirectStatusName,
      displayStatus: derived.displayStatus,
      statusSource: derived.source,
      eligibleForClosure: derived.eligibleForClosure,
      linkedIncidentCount: incidentStatuses.length,
    };
  });

  const searchNeedle = filters.search?.trim().toLowerCase();
  const severityNeedle = filters.severity?.trim().toLowerCase();

  return mapped.filter((item) => {
    if (searchNeedle) {
      const haystack = `${item.disasterName} ${item.disasterType} ${item.description ?? ''} ${item.displayStatus}`.toLowerCase();
      if (!haystack.includes(searchNeedle)) {
        return false;
      }
    }
    if (severityNeedle && item.severityLevel.toLowerCase() !== severityNeedle) {
      return false;
    }
    if (filters.statusSource && item.statusSource !== filters.statusSource) {
      return false;
    }
    if (
      filters.eligibleForClosure !== undefined &&
      item.eligibleForClosure !== filters.eligibleForClosure
    ) {
      return false;
    }
    return true;
  });
}

const NON_PUBLIC_INCIDENT_STATUSES = new Set([
  'incident recorded',
  'reported',
  'pending',
  'pending verification',
  'unverified',
  'rejected',
  'cancelled',
]);

function isHiddenFromPublic(statusName: string, isLinkedToDisaster = false): boolean {
  const key = statusName.trim().toLowerCase();
  if (key === 'incident recorded' && isLinkedToDisaster) {
    return false;
  }
  return NON_PUBLIC_INCIDENT_STATUSES.has(key);
}

async function getDisasterStatusHistory(
  disasterId: number,
  hideInternalUserIds = false,
): Promise<DisasterHistoryItem[]> {
  const rows = await executeReadQuery<DisasterHistoryRow[]>(
    `SELECT
       ds.DSH_ID,
       st.StatusName,
       st.StatusScope,
       DATE_FORMAT(ds.EffectedAt, '%Y-%m-%dT%H:%i:%sZ') AS EffectedAt,
       ds.ChangedBy,
       TRIM(CONCAT_WS(' ', ui.F_Name, ui.M_Name, ui.L_Name)) AS ChangedByName
     FROM disaster_status ds
     INNER JOIN status_types st ON ds.ST_ID = st.ST_ID
     LEFT JOIN user_info ui ON ds.ChangedBy = ui.U_ID
     WHERE ds.DI_ID = ?
     ORDER BY ds.EffectedAt ASC, ds.DSH_ID ASC`,
    [disasterId],
  );

  return rows.map((row, index) => ({
    historyId: Number(row.DSH_ID),
    statusName: row.StatusName,
    statusScope: row.StatusScope,
    previousStatus: index === 0 ? null : (rows[index - 1]?.StatusName ?? null),
    effectedAt: formatDate(row.EffectedAt),
    changedByUserId: hideInternalUserIds ? null : Number(row.ChangedBy),
    changedByName: hideInternalUserIds ? row.StatusScope : cleanName(row.ChangedByName),
  }));
}

// Use the same allocation rule on both entry points and the timeline itself.
// A released allocation still grants access to its history.
const OFFICER_INCIDENT_ACCESS = `EXISTS (
  SELECT 1 FROM incident_allocation own_ia
  JOIN user_info own_ui ON own_ui.U_ID = own_ia.U_ID
  WHERE own_ia.IN_ID = i.IN_ID AND own_ui.AuthorityTypeID = ?
)`;

function officerScope(actor?: ActorContext): number | undefined {
  if (actor?.role !== 'Government_Officer') return undefined;
  if (actor.authorityTypeId == null) {
    throw new HttpError(403, 'Government officer account has no verified authority membership.');
  }
  return actor.authorityTypeId;
}

export async function getDisasterStatusById(
  disasterId: number,
  actor?: ActorContext,
): Promise<DisasterStatusDetail> {
  const isCivilian = !actor || actor.role === 'Civilian';
  const authorityId = officerScope(actor);
  const rows = await executeReadQuery<DisasterRow[]>(
    `SELECT
       d.DI_ID,
       d.DisasterName,
       d.Description,
       DATE_FORMAT(d.EventCreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS EventCreatedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       d.StatusID AS DirectStatusId,
       st.StatusName AS DirectStatusName,
       ST_X(ST_SRID(d.Location, 0)) AS Longitude,
       ST_Y(ST_SRID(d.Location, 0)) AS Latitude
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

  const [incidentRows, history] = await Promise.all([
    executeReadQuery<DisasterIncidentRow[]>(
      `SELECT
         di.DI_ID,
         i.IN_ID,
         i.Name AS IncidentName,
         st.StatusName,
         sl.Level_Name,
         sl.Color,
         DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS RecordedAt,
         i.RecordedBy,
         ${authorityId === undefined ? '1' : OFFICER_INCIDENT_ACCESS} AS CanViewTimeline
       FROM disaster_incidents di
       INNER JOIN incidents i ON di.IN_ID = i.IN_ID
       INNER JOIN status_types st ON i.StatusID = st.ST_ID
       INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
       WHERE di.DI_ID = ? AND i.IsDeleted = 0
       ORDER BY i.RecordedAt DESC`,
      authorityId === undefined ? [disasterId] : [authorityId, disasterId],
    ),
    getDisasterStatusHistory(disasterId, isCivilian),
  ]);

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
    directStatusId: disaster.DirectStatusId !== null ? Number(disaster.DirectStatusId) : null,
    directStatus: disaster.DirectStatusName,
    displayStatus: derived.displayStatus,
    statusSource: derived.source,
    eligibleForClosure: derived.eligibleForClosure,
    linkedIncidentCount: incidentRows.length,
    incidents: incidentRows
      .filter((row) => {
        // Derive the global disaster status above, then return only accessible links.
        if (authorityId !== undefined) return Number(row.CanViewTimeline) === 1;
        if (!isCivilian) return true;
        const recordedBy = Number((row as unknown as { RecordedBy?: number }).RecordedBy);
        return (
          !isHiddenFromPublic(row.StatusName, true) ||
          (actor !== undefined && recordedBy === actor.userId)
        );
      })
      .map((row) => ({
      incidentId: Number(row.IN_ID),
      name: row.IncidentName,
      status: row.StatusName,
      severityLevel: row.Level_Name,
      severityColor: row.Color,
      recordedAt: formatDate(row.RecordedAt),
    })),
    history,
  };
}

// Allows admins to update a standalone disaster or close one when all incidents are closed
export async function updateDisasterStatus(
  disasterId: number,
  statusId: number,
  actor: ActorContext,
): Promise<StatusUpdateResult> {
  return runInTransaction(async (tx) => {
    const disasterRows = await tx.queryRead<DisasterRow[]>(
      `SELECT
         d.DI_ID,
         d.DisasterName,
         d.Description,
         DATE_FORMAT(d.EventCreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS EventCreatedAt,
         dt.TypeName,
         sl.Level_Name,
         sl.Level_No,
         sl.Color,
         d.StatusID AS DirectStatusId,
         st.StatusName AS DirectStatusName,
         ST_X(ST_SRID(d.Location, 0)) AS Longitude,
         ST_Y(ST_SRID(d.Location, 0)) AS Latitude
       FROM disasters d
       INNER JOIN disaster_types dt ON d.DT_ID = dt.DT_ID
       INNER JOIN severity_levels sl ON d.SL_ID = sl.SL_ID
       LEFT JOIN status_types st ON d.StatusID = st.ST_ID
       WHERE d.DI_ID = ?`,
      [disasterId],
    );
    const disaster = disasterRows[0];
    if (!disaster) {
      throw new HttpError(404, `Disaster ${disasterId} not found.`);
    }

    const targetStatus = await resolveActiveStatusType(tx, statusId, ['Administrator']);
    if (disaster.DirectStatusId !== null && Number(disaster.DirectStatusId) === targetStatus.id) {
      throw new HttpError(
        409,
        `Disaster #${disasterId} already has status "${targetStatus.name}".`,
      );
    }

    const linkedIncidentRows = await tx.queryRead<StatusNameRow[]>(
      `SELECT st.StatusName
       FROM disaster_incidents di
       INNER JOIN incidents i ON di.IN_ID = i.IN_ID
       INNER JOIN status_types st ON i.StatusID = st.ST_ID
       WHERE di.DI_ID = ? AND i.IsDeleted = 0`,
      [disasterId],
    );

    const linkedStatuses = linkedIncidentRows.map((row) => row.StatusName);
    const currentDerived = deriveDisasterStatus(disaster.DirectStatusName, linkedStatuses);

    if (linkedStatuses.length > 0) {
      if (!currentDerived.eligibleForClosure) {
        throw new HttpError(
          409,
          'Disaster status is derived from active associated incidents and cannot be overridden directly until all incidents are closed.',
        );
      }
      if (!isDisasterClosureStatusName(targetStatus.name)) {
        throw new HttpError(
          409,
          'All associated incidents are closed. Only a closure status (e.g. Closed or Resolved) can be applied.',
        );
      }
    }

    await tx.queryWrite(
      `UPDATE disasters
       SET StatusID = ?
       WHERE DI_ID = ?`,
      [targetStatus.id, disasterId],
    );

    await tx.queryWrite(
      `INSERT INTO disaster_status (DI_ID, ST_ID, ChangedBy)
       VALUES (?, ?, ?)`,
      [disasterId, targetStatus.id, actor.userId],
    );

    return {
      entityType: 'disaster',
      entityId: disasterId,
      previousStatus: disaster.DirectStatusName ?? currentDerived.displayStatus,
      newStatus: targetStatus.name,
      changedByUserId: actor.userId,
      changedAt: new Date().toISOString(),
    };
  });
}

export async function listIncidents(
  filters: IncidentFilterOptions = {},
  actor?: ActorContext,
): Promise<IncidentListItem[]> {
  if (!actor) {
    throw new HttpError(401, 'Authentication is required to list incidents.');
  }
  if (
    actor.role === 'Civilian' &&
    filters.recordedBy !== undefined &&
    filters.recordedBy !== actor.userId
  ) {
    throw new HttpError(403, 'Civilians can only access their own reported incidents.');
  }
  const conditions: string[] = ['i.IsDeleted = 0'];
  const params: SqlParam[] = [];

  const authorityId = officerScope(actor);
  if (authorityId !== undefined) {
    conditions.push(OFFICER_INCIDENT_ACCESS);
    params.push(authorityId);
  }
  if (filters.disasterId !== undefined) {
    conditions.push('di.DI_ID = ?');
    params.push(filters.disasterId);
  }
  if (filters.recordedBy !== undefined) {
    conditions.push('i.RecordedBy = ?');
    params.push(filters.recordedBy);
  }

  const rows = await executeReadQuery<IncidentListRow[]>(
    `SELECT
       i.IN_ID,
       i.Name,
       i.Description,
       DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS RecordedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       i.StatusID,
       st.StatusName AS CurrentStatusName,
       di.DI_ID,
       d.DisasterName,
       ST_X(ST_SRID(i.Location, 0)) AS Longitude,
       ST_Y(ST_SRID(i.Location, 0)) AS Latitude
     FROM incidents i
     INNER JOIN disaster_types dt ON i.DT_ID = dt.DT_ID
     INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
     INNER JOIN status_types st ON i.StatusID = st.ST_ID
     LEFT JOIN disaster_incidents di ON i.IN_ID = di.IN_ID
     LEFT JOIN disasters d ON di.DI_ID = d.DI_ID
     WHERE ${conditions.join(' AND ')}
     ORDER BY i.RecordedAt DESC`,
    params,
  );

  const searchNeedle = filters.search?.trim().toLowerCase();
  const severityNeedle = filters.severity?.trim().toLowerCase();
  const statusNeedle = filters.status?.trim().toLowerCase();

  return rows
    .map((row) => ({
      incidentId: Number(row.IN_ID),
      name: row.Name,
      description: row.Description,
      disasterType: row.TypeName,
      severityLevel: row.Level_Name,
      severityNo: Number(row.Level_No),
      severityColor: row.Color,
      currentStatusId: Number(row.StatusID),
      currentStatus: row.CurrentStatusName,
      location: toCoordinates(row.Longitude, row.Latitude),
      recordedAt: formatDate(row.RecordedAt),
      linkedDisaster:
        row.DI_ID !== null && row.DisasterName !== null
          ? {
              disasterId: Number(row.DI_ID),
              disasterName: row.DisasterName,
            }
          : null,
    }))
    .filter((item) => {
      if (searchNeedle) {
        const haystack = `${item.name} ${item.disasterType} ${item.description ?? ''} ${item.linkedDisaster?.disasterName ?? ''}`.toLowerCase();
        if (!haystack.includes(searchNeedle)) {
          return false;
        }
      }
      if (severityNeedle && item.severityLevel.toLowerCase() !== severityNeedle) {
        return false;
      }
      if (
        actor.role === 'Civilian' &&
        filters.recordedBy === undefined &&
        isHiddenFromPublic(item.currentStatus, item.linkedDisaster !== null)
      ) {
        return false;
      }
      if (statusNeedle && item.currentStatus.toLowerCase() !== statusNeedle) {
        return false;
      }
      return true;
    });
}

async function getIncidentStatusHistory(
  incidentId: number,
  hideInternalUserIds: boolean,
  authorityTypeId?: number,
): Promise<IncidentHistoryItem[]> {
  // Shared incidents can contain changes made by several authorities.
  // Filter before computing previousStatus so hidden transitions stay private.
  const conditions = ['ist.IN_ID = ?'];
  const params: SqlParam[] = [incidentId];
  if (authorityTypeId !== undefined) {
    conditions.push('ui.AuthorityTypeID = ?');
    params.push(authorityTypeId);
  }
  const rows = await executeReadQuery<IncidentHistoryRow[]>(
    `SELECT
       ist.ISH_ID,
       st.StatusName,
       st.StatusScope,
       DATE_FORMAT(ist.EffectedAt, '%Y-%m-%dT%H:%i:%sZ') AS EffectedAt,
       ist.ChangedBy,
       TRIM(CONCAT_WS(' ', ui.F_Name, ui.M_Name, ui.L_Name)) AS ChangedByName
     FROM incident_status ist
     INNER JOIN status_types st ON ist.ST_ID = st.ST_ID
     LEFT JOIN user_info ui ON ist.ChangedBy = ui.U_ID
     WHERE ${conditions.join(' AND ')}
     ORDER BY ist.EffectedAt ASC, ist.ISH_ID ASC`,
    params,
  );

  return rows.map((row, index) => ({
    historyId: Number(row.ISH_ID),
    statusName: row.StatusName,
    statusScope: row.StatusScope,
    previousStatus: index === 0 ? null : (rows[index - 1]?.StatusName ?? null),
    effectedAt: formatDate(row.EffectedAt),
    changedByUserId: hideInternalUserIds ? null : Number(row.ChangedBy),
    changedByName: hideInternalUserIds ? row.StatusScope : cleanName(row.ChangedByName),
  }));
}

async function getIncidentTeamStatusHistory(
  incidentId: number,
  hideInternalUserIds: boolean,
  authorityTypeId?: number,
): Promise<TeamStatusHistoryItem[]> {
  const conditions = ['ia.IN_ID = ?'];
  const params: SqlParam[] = [incidentId];
  if (authorityTypeId !== undefined) {
    conditions.push('officer_ui.AuthorityTypeID = ?', 'ui.AuthorityTypeID = ?');
    params.push(authorityTypeId, authorityTypeId);
  }
  const rows = await executeReadQuery<TeamStatusHistoryRow[]>(
    `SELECT
       tsh.TSH_ID,
       tsh.TA_ID,
       st.StatusName,
       tsh.ChangedBy,
       TRIM(CONCAT_WS(' ', ui.F_Name, ui.M_Name, ui.L_Name)) AS ChangedByName,
       DATE_FORMAT(tsh.ChangedAt, '%Y-%m-%dT%H:%i:%sZ') AS ChangedAt,
       tsh.Notes
     FROM team_allocation_status_history tsh
     INNER JOIN team_allocation ta ON tsh.TA_ID = ta.TA_ID
     INNER JOIN incident_allocation ia ON ta.AL_ID = ia.AL_ID
     INNER JOIN status_types st ON tsh.ST_ID = st.ST_ID
     LEFT JOIN user_info officer_ui ON ia.U_ID = officer_ui.U_ID
     LEFT JOIN user_info ui ON tsh.ChangedBy = ui.U_ID
     WHERE ${conditions.join(' AND ')}
     ORDER BY tsh.TA_ID ASC, tsh.ChangedAt ASC, tsh.TSH_ID ASC`,
    params,
  );

  const lastStatusByTeam = new Map<number, string>();
  return rows.map((row) => {
    const teamAllocationId = Number(row.TA_ID);
    const previousStatus = lastStatusByTeam.get(teamAllocationId) ?? null;
    lastStatusByTeam.set(teamAllocationId, row.StatusName);

    return {
      historyId: Number(row.TSH_ID),
      teamAllocationId,
      statusName: row.StatusName,
      previousStatus,
      changedByUserId: hideInternalUserIds ? null : Number(row.ChangedBy),
      changedByName: hideInternalUserIds ? 'Response Team' : cleanName(row.ChangedByName),
      changedAt: formatDate(row.ChangedAt),
      notes: hideInternalUserIds ? null : row.Notes,
    };
  });
}

const REPORT_FORMATS = new Map([
  ['image/jpeg', 'JPEG'], ['image/png', 'PNG'], ['image/webp', 'WEBP'],
  ['image/gif', 'GIF'], ['image/heic', 'HEIC'], ['video/mp4', 'MP4'],
  ['video/quicktime', 'MOV'], ['video/webm', 'WEBM'],
]);

async function readOwnAttachments(
  incidentId: number,
  userId: number,
): Promise<NonNullable<IncidentProgressDetail['attachments']>> {
  const rows = await executeReadQuery<ReportAttachmentRow[]>(
    `SELECT a.FileName, a.FileType, a.MimeType, a.UploadStatus
     FROM incident_attachments a
     INNER JOIN incidents i ON i.IN_ID = a.IN_ID
     WHERE a.IN_ID = ? AND i.RecordedBy = ? AND a.UploadedBy = ? AND i.IsDeleted = 0
     ORDER BY a.UploadedAt, a.AT_ID`,
    [incidentId, userId, userId],
  );
  return rows.map((row) => {
    const name = row.FileName.split(/[?#]/)[0].split(/[\\/]/).pop()?.trim() || 'Attachment';
    const mime = row.MimeType?.split(';')[0].trim().toLowerCase() ?? '';
    const ext = name.match(/\.(png|jpe?g|webp|gif|heic|mp4|mov|webm)$/i)?.[1];
    return {
      name,
      type: row.FileType,
      format: REPORT_FORMATS.get(mime) ?? ext?.toUpperCase() ?? null,
      status: row.UploadStatus,
    };
  });
}

export async function getIncidentProgressById(
  incidentId: number,
  actor?: ActorContext,
): Promise<IncidentProgressDetail> {
  if (!actor) {
    throw new HttpError(401, 'Authentication is required to view incident progress.');
  }
  const isCivilian = actor.role === 'Civilian';
  const officerAuthorityTypeId = officerScope(actor);
  const incidentConditions = ['i.IN_ID = ?', 'i.IsDeleted = 0'];
  const incidentParams: SqlParam[] = [incidentId];
  if (officerAuthorityTypeId !== undefined) {
    incidentConditions.push(OFFICER_INCIDENT_ACCESS);
    incidentParams.push(officerAuthorityTypeId);
  }

  const rows = await executeReadQuery<IncidentDetailRow[]>(
    `SELECT
       i.IN_ID,
       i.Name,
       i.Description,
       i.RecordedBy,
       DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS RecordedAt,
       DATE_FORMAT(i.ViewedAt, '%Y-%m-%dT%H:%i:%sZ') AS ViewedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       i.StatusID,
       st.StatusName AS CurrentStatusName,
       di.DI_ID,
       d.DisasterName,
       ST_X(ST_SRID(i.Location, 0)) AS Longitude,
       ST_Y(ST_SRID(i.Location, 0)) AS Latitude
     FROM incidents i
     INNER JOIN disaster_types dt ON i.DT_ID = dt.DT_ID
     INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
     INNER JOIN status_types st ON i.StatusID = st.ST_ID
     LEFT JOIN disaster_incidents di ON i.IN_ID = di.IN_ID
     LEFT JOIN disasters d ON di.DI_ID = d.DI_ID
     WHERE ${incidentConditions.join(' AND ')}`,
    incidentParams,
  );

  const incident = rows[0];
  if (!incident) {
    throw new HttpError(404, `Incident ${incidentId} not found.`);
  }
  const recordedBy = Number(incident.RecordedBy);
  if (
    isCivilian &&
    isHiddenFromPublic(incident.CurrentStatusName, incident.DI_ID !== null) &&
    recordedBy !== actor.userId
  ) {
    throw new HttpError(403, 'You do not have permission to view this incident report.');
  }

  const allocConditions = ['ia.IN_ID = ?'];
  const allocParams: SqlParam[] = [incidentId];
  if (officerAuthorityTypeId !== undefined) {
    allocConditions.push('officer_ui.AuthorityTypeID = ?');
    allocParams.push(officerAuthorityTypeId);
  }

  const [allocations, history, teamHistory, attachments] = await Promise.all([
    executeReadQuery<IncidentAllocationRow[]>(
      `SELECT
         ta.TA_ID,
         ia.AL_ID,
         ia.AllocationStatus,
         ta.AllocatedTo,
         TRIM(CONCAT_WS(' ', ui.F_Name, ui.M_Name, ui.L_Name)) AS ResponderName,
         ta.CurrentStatusID,
         st.StatusName AS CurrentStatusName,
         DATE_FORMAT(ta.AddedAt, '%Y-%m-%dT%H:%i:%sZ') AS AddedAt
       FROM incident_allocation ia
       INNER JOIN team_allocation ta ON ia.AL_ID = ta.AL_ID
       INNER JOIN status_types st ON ta.CurrentStatusID = st.ST_ID
       LEFT JOIN user_info officer_ui ON ia.U_ID = officer_ui.U_ID
       LEFT JOIN user_info ui ON ta.AllocatedTo = ui.U_ID
       WHERE ${allocConditions.join(' AND ')}
       ORDER BY ta.AddedAt DESC`,
      allocParams,
    ),
    getIncidentStatusHistory(incidentId, isCivilian, officerAuthorityTypeId),
    getIncidentTeamStatusHistory(incidentId, isCivilian, officerAuthorityTypeId),
    isCivilian && recordedBy === actor.userId
      ? readOwnAttachments(incidentId, actor.userId)
      : undefined,
  ]);

  return {
    incidentId: Number(incident.IN_ID),
    name: incident.Name,
    description: incident.Description,
    disasterType: incident.TypeName,
    severityLevel: incident.Level_Name,
    severityNo: Number(incident.Level_No),
    severityColor: incident.Color,
    currentStatusId: Number(incident.StatusID),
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
      allocatedToUserId: isCivilian ? null : Number(row.AllocatedTo),
      responderName: isCivilian ? 'Assigned Response Team' : cleanName(row.ResponderName),
      currentTeamStatusId: Number(row.CurrentStatusID),
      currentTeamStatus: row.CurrentStatusName,
      addedAt: formatDate(row.AddedAt),
    })),
    history,
    teamHistory,
    ...(attachments !== undefined ? { attachments } : {}),
  };
}

// Updates incident status, logs history/notes, and recalculates parent disaster status
export async function updateIncidentOperationalStatus(
  incidentId: number,
  input: { statusId: number; notes?: string },
  actor: ActorContext,
): Promise<StatusUpdateResult> {
  return runInTransaction(async (tx) => {
    const incidentRows = await tx.queryRead<IncidentListRow[]>(
      `SELECT
         i.IN_ID,
         i.Name,
         i.Description,
         DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS RecordedAt,
         dt.TypeName,
         sl.Level_Name,
         sl.Level_No,
         sl.Color,
         i.StatusID,
         st.StatusName AS CurrentStatusName,
         di.DI_ID,
         d.DisasterName,
         dst.StatusName AS ParentDisasterStatusName,
         ST_X(ST_SRID(i.Location, 0)) AS Longitude,
         ST_Y(ST_SRID(i.Location, 0)) AS Latitude
       FROM incidents i
       INNER JOIN disaster_types dt ON i.DT_ID = dt.DT_ID
       INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
       INNER JOIN status_types st ON i.StatusID = st.ST_ID
       LEFT JOIN disaster_incidents di ON i.IN_ID = di.IN_ID
       LEFT JOIN disasters d ON di.DI_ID = d.DI_ID
       LEFT JOIN status_types dst ON d.StatusID = dst.ST_ID
       WHERE i.IN_ID = ? AND i.IsDeleted = 0`,
      [incidentId],
    );
    const incident = incidentRows[0];
    if (!incident) {
      throw new HttpError(404, `Incident ${incidentId} not found.`);
    }
    if (
      actor.role === 'Emergency_Team' &&
      incident.ParentDisasterStatusName &&
      isDisasterClosureStatusName(incident.ParentDisasterStatusName)
    ) {
      throw new HttpError(
        409,
        `Parent disaster is already ${incident.ParentDisasterStatusName}. Operational status can no longer be updated by responders.`,
      );
    }

    const allowedScopes: ReadonlyArray<StatusScope> =
      actor.role === 'Emergency_Team' ? ['Team'] : ['Team', 'Authorities', 'Administrator'];
    if (actor.role === 'Emergency_Team' && isClosedStatusName(incident.CurrentStatusName)) {
      throw new HttpError(
        409,
        `Incident is already ${incident.CurrentStatusName}. Operational status updates are locked.`,
      );
    }
    const targetStatus = await resolveActiveStatusType(tx, input.statusId, allowedScopes);
    if (Number(incident.StatusID) === targetStatus.id) {
      throw new HttpError(
        409,
        `Incident #${incidentId} already has status "${targetStatus.name}".`,
      );
    }

    let matchedTeamAllocationId: number | null = null;
    if (actor.role === 'Emergency_Team') {
      const assignmentRows = await tx.queryRead<TeamAllocationLookupRow[]>(
        `SELECT
           ta.TA_ID,
           ta.AL_ID,
           ia.IN_ID,
           ia.AllocationStatus,
           ta.AllocatedTo,
           ta.CurrentStatusID,
           st.StatusName AS CurrentStatusName,
           NULL AS OfficerAuthorityTypeId
         FROM team_allocation ta
         INNER JOIN incident_allocation ia ON ta.AL_ID = ia.AL_ID
         INNER JOIN status_types st ON ta.CurrentStatusID = st.ST_ID
         WHERE ia.IN_ID = ?`,
        [incidentId],
      );
      const assignment = assignmentRows.find((row) => Number(row.AllocatedTo) === actor.userId);
      if (!assignment) {
        throw new HttpError(
          403,
          'Responders can only update operational status for incidents assigned to their team.',
        );
      }
      if (isClosedStatusName(targetStatus.name)) {
        const otherActiveTeams = assignmentRows.filter((row) => {
          if (Number(row.TA_ID) === Number(assignment.TA_ID)) {
            return false;
          }
          const teamStatusKey = (row.CurrentStatusName ?? '').trim().toLowerCase();
          const allocStatusKey = (row.AllocationStatus ?? '').trim().toLowerCase();
          return (
            !INACTIVE_TEAM_STATUS_NAMES.has(teamStatusKey) &&
            !INACTIVE_TEAM_STATUS_NAMES.has(allocStatusKey)
          );
        });
        if (otherActiveTeams.length > 0) {
          throw new HttpError(
            409,
            `Cannot mark incident as ${targetStatus.name} while ${otherActiveTeams.length} other assigned response team(s) are still active. Use "Update My Team Status" to complete your own assignment first.`,
          );
        }
      }
      matchedTeamAllocationId = Number(assignment.TA_ID);
    }

    await tx.queryWrite(
      `UPDATE incidents
       SET StatusID = ?
       WHERE IN_ID = ? AND IsDeleted = 0`,
      [targetStatus.id, incidentId],
    );

    await tx.queryWrite(
      `INSERT INTO incident_status (IN_ID, ST_ID, ChangedBy)
       VALUES (?, ?, ?)`,
      [incidentId, targetStatus.id, actor.userId],
    );

    if (matchedTeamAllocationId !== null) {
      await tx.queryWrite(
        `UPDATE team_allocation
         SET CurrentStatusID = ?
         WHERE TA_ID = ?`,
        [targetStatus.id, matchedTeamAllocationId],
      );
      await tx.queryWrite(
        `INSERT INTO team_allocation_status_history (TA_ID, ST_ID, ChangedBy, Notes)
         VALUES (?, ?, ?, ?)`,
        [matchedTeamAllocationId, targetStatus.id, actor.userId, input.notes?.trim() || null],
      );
    }

    let derivedDisasterStatus: StatusUpdateResult['derivedDisasterStatus'] = null;
    if (incident.DI_ID !== null) {
      const parentRows = await tx.queryRead<ParentDisasterLookupRow[]>(
        `SELECT d.DI_ID, st.StatusName AS DirectStatusName
         FROM disasters d
         LEFT JOIN status_types st ON d.StatusID = st.ST_ID
         WHERE d.DI_ID = ?`,
        [incident.DI_ID],
      );
      const siblingRows = await tx.queryRead<StatusNameRow[]>(
        `SELECT st.StatusName
         FROM disaster_incidents di
         INNER JOIN incidents i ON di.IN_ID = i.IN_ID
         INNER JOIN status_types st ON i.StatusID = st.ST_ID
         WHERE di.DI_ID = ? AND i.IsDeleted = 0`,
        [incident.DI_ID],
      );
      const derived = deriveDisasterStatus(
        parentRows[0]?.DirectStatusName ?? null,
        siblingRows.map((row) => row.StatusName),
      );
      derivedDisasterStatus = {
        disasterId: Number(incident.DI_ID),
        displayStatus: derived.displayStatus,
        statusSource: derived.source,
        eligibleForClosure: derived.eligibleForClosure,
      };
    }

    return {
      entityType: 'incident',
      entityId: incidentId,
      previousStatus: incident.CurrentStatusName,
      newStatus: targetStatus.name,
      changedByUserId: actor.userId,
      changedAt: new Date().toISOString(),
      notes: input.notes?.trim() || null,
      derivedDisasterStatus,
    };
  });
}

export async function listResponderAssignments(
  userId: number,
  actor?: ActorContext,
): Promise<ResponderAssignmentItem[]> {
  if (!actor) {
    throw new HttpError(401, 'Authentication is required to view responder assignments.');
  }
  if (actor.role === 'Civilian') {
    throw new HttpError(403, 'Civilians are not authorized to view responder assignments.');
  }
  if (actor.role === 'Emergency_Team' && actor.userId !== userId) {
    throw new HttpError(403, 'Responders can only view assignments belonging to their own team.');
  }
  if (actor.role === 'Government_Officer') {
    if (actor.authorityTypeId === undefined) {
      throw new HttpError(403, 'Government officer account has no verified authority membership.');
    }
    const targetRows = await executeReadQuery<
      Array<import('mysql2/promise').RowDataPacket & { AuthorityTypeID: number | null }>
    >('SELECT AuthorityTypeID FROM user_info WHERE U_ID = ? LIMIT 1', [userId]);
    const targetAuthority = targetRows[0]?.AuthorityTypeID ?? null;
    if (targetAuthority === null || Number(targetAuthority) !== actor.authorityTypeId) {
      throw new HttpError(
        403,
        'Government officers can only view assignments for response teams within their own authority.',
      );
    }
  }

  const rows = await executeReadQuery<ResponderAssignmentRow[]>(
    `SELECT
       ta.TA_ID,
       ia.AL_ID,
       i.IN_ID,
       i.Name AS IncidentName,
       i.Description,
       DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS RecordedAt,
       dt.TypeName,
       sl.Level_Name,
       sl.Level_No,
       sl.Color,
       ia.AllocationStatus,
       ta.CurrentStatusID AS CurrentTeamStatusId,
       tst.StatusName AS CurrentTeamStatus,
       i.StatusID AS IncidentStatusId,
       ist.StatusName AS IncidentStatus,
       ST_X(ST_SRID(i.Location, 0)) AS Longitude,
       ST_Y(ST_SRID(i.Location, 0)) AS Latitude,
       DATE_FORMAT(ta.AddedAt, '%Y-%m-%dT%H:%i:%sZ') AS AddedAt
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
    currentTeamStatusId: Number(row.CurrentTeamStatusId),
    currentTeamStatus: row.CurrentTeamStatus,
    incidentStatusId: Number(row.IncidentStatusId),
    incidentStatus: row.IncidentStatus,
    location: toCoordinates(row.Longitude, row.Latitude),
    recordedAt: formatDate(row.RecordedAt),
    assignedAt: formatDate(row.AddedAt),
  }));
}

export async function listAuthorityAllocations(
  actor: ActorContext,
  incidentId?: number,
): Promise<AuthorityAllocationItem[]> {
  const conditions: string[] = ['i.IsDeleted = 0'];
  const params: SqlParam[] = [];

  if (incidentId !== undefined) {
    conditions.push('ia.IN_ID = ?');
    params.push(incidentId);
  }
  if (actor.role === 'Government_Officer') {
    if (actor.authorityTypeId === undefined) {
      throw new HttpError(403, 'Government officer account has no verified authority membership.');
    }
    conditions.push('officer_ui.AuthorityTypeID = ?');
    params.push(actor.authorityTypeId);
  }

  const rows = await executeReadQuery<AuthorityAllocationRow[]>(
    `SELECT
       ia.AL_ID,
       i.IN_ID,
       i.Name AS IncidentName,
       dt.TypeName,
       sl.Level_Name,
       sl.Color,
       ist.StatusName AS IncidentStatus,
       ia.U_ID AS AuthorityUserId,
       TRIM(CONCAT_WS(' ', officer_ui.F_Name, officer_ui.M_Name, officer_ui.L_Name)) AS AuthorityOfficerName,
       ia.AllocationStatus,
       DATE_FORMAT(ia.AddedAt, '%Y-%m-%dT%H:%i:%sZ') AS AllocationAddedAt,
       ta.TA_ID,
       ta.AllocatedTo,
       TRIM(CONCAT_WS(' ', team_ui.F_Name, team_ui.M_Name, team_ui.L_Name)) AS ResponderName,
       ta.CurrentStatusID AS CurrentTeamStatusId,
       tst.StatusName AS CurrentTeamStatus,
       DATE_FORMAT(ta.AddedAt, '%Y-%m-%dT%H:%i:%sZ') AS TeamAddedAt
     FROM incident_allocation ia
     INNER JOIN incidents i ON ia.IN_ID = i.IN_ID
     INNER JOIN disaster_types dt ON i.DT_ID = dt.DT_ID
     INNER JOIN severity_levels sl ON i.SL_ID = sl.SL_ID
     INNER JOIN status_types ist ON i.StatusID = ist.ST_ID
     LEFT JOIN user_info officer_ui ON ia.U_ID = officer_ui.U_ID
     LEFT JOIN team_allocation ta ON ia.AL_ID = ta.AL_ID
     LEFT JOIN status_types tst ON ta.CurrentStatusID = tst.ST_ID
     LEFT JOIN user_info team_ui ON ta.AllocatedTo = team_ui.U_ID
     WHERE ${conditions.join(' AND ')}
     ORDER BY ia.AddedAt DESC, ta.AddedAt DESC`,
    params,
  );

  const grouped = new Map<number, AuthorityAllocationItem>();
  for (const row of rows) {
    const allocationId = Number(row.AL_ID);
    let item = grouped.get(allocationId);
    if (!item) {
      item = {
        allocationId,
        incidentId: Number(row.IN_ID),
        incidentName: row.IncidentName,
        disasterType: row.TypeName,
        severityLevel: row.Level_Name,
        severityColor: row.Color,
        incidentStatus: row.IncidentStatus,
        authorityUserId: Number(row.AuthorityUserId),
        authorityOfficerName: cleanName(row.AuthorityOfficerName),
        allocationStatus: row.AllocationStatus,
        addedAt: formatDate(row.AllocationAddedAt),
        teams: [],
      };
      grouped.set(allocationId, item);
    }

    if (
      row.TA_ID !== null &&
      row.AllocatedTo !== null &&
      row.CurrentTeamStatusId !== null &&
      row.CurrentTeamStatus !== null &&
      row.TeamAddedAt !== null
    ) {
      item.teams.push({
        teamAllocationId: Number(row.TA_ID),
        allocatedToUserId: Number(row.AllocatedTo),
        responderName: cleanName(row.ResponderName),
        currentTeamStatusId: Number(row.CurrentTeamStatusId),
        currentTeamStatus: row.CurrentTeamStatus,
        addedAt: formatDate(row.TeamAddedAt),
      });
    }
  }

  return Array.from(grouped.values());
}

// Updates an authority allocation status
export async function updateAllocationStatus(
  allocationId: number,
  allocationStatus: AllocationStatusValue,
  actor: ActorContext,
): Promise<StatusUpdateResult> {
  return runInTransaction(async (tx) => {
    const rows = await tx.queryRead<AllocationLookupRow[]>(
      `SELECT
         ia.AL_ID,
         ia.IN_ID,
         ia.U_ID,
         ia.AllocationStatus,
         ui.AuthorityTypeID AS OfficerAuthorityTypeId,
         inc_st.StatusName AS IncidentStatusName,
         dst.StatusName AS ParentDisasterStatusName
       FROM incident_allocation ia
       INNER JOIN incidents i ON ia.IN_ID = i.IN_ID
       INNER JOIN status_types inc_st ON i.StatusID = inc_st.ST_ID
       LEFT JOIN disaster_incidents di ON i.IN_ID = di.IN_ID
       LEFT JOIN disasters d ON di.DI_ID = d.DI_ID
       LEFT JOIN status_types dst ON d.StatusID = dst.ST_ID
       LEFT JOIN user_info ui ON ia.U_ID = ui.U_ID
       WHERE ia.AL_ID = ? AND i.IsDeleted = 0`,
      [allocationId],
    );
    const allocation = rows[0];
    if (!allocation) {
      throw new HttpError(404, `Allocation ${allocationId} not found.`);
    }
    if (allocation.IncidentStatusName && isClosedStatusName(allocation.IncidentStatusName)) {
      throw new HttpError(
        409,
        `Incident is already ${allocation.IncidentStatusName}. Allocation status can no longer be changed.`,
      );
    }
    if (
      allocation.ParentDisasterStatusName &&
      isDisasterClosureStatusName(allocation.ParentDisasterStatusName)
    ) {
      throw new HttpError(
        409,
        `Parent disaster is already ${allocation.ParentDisasterStatusName}. Allocation status can no longer be changed.`,
      );
    }
    if (allocation.AllocationStatus === allocationStatus) {
      throw new HttpError(
        409,
        `Allocation #${allocationId} already has status "${allocationStatus}".`,
      );
    }

    if (actor.role === 'Government_Officer') {
      if (actor.authorityTypeId === undefined) {
        throw new HttpError(403, 'Government officer account has no verified authority membership.');
      }
      if (
        allocation.OfficerAuthorityTypeId === null ||
        Number(allocation.OfficerAuthorityTypeId) !== actor.authorityTypeId
      ) {
        throw new HttpError(
          403,
          'Government officers can only update allocation statuses belonging to their own authority.',
        );
      }
    }

    await tx.queryWrite(
      `UPDATE incident_allocation
       SET AllocationStatus = ?
       WHERE AL_ID = ?`,
      [allocationStatus, allocationId],
    );

    return {
      entityType: 'allocation',
      entityId: allocationId,
      previousStatus: allocation.AllocationStatus,
      newStatus: allocationStatus,
      changedByUserId: actor.userId,
      changedAt: new Date().toISOString(),
    };
  });
}

// Updates a response team assignment status and logs field notes
export async function updateTeamAllocationStatus(
  teamAllocationId: number,
  input: { statusId: number; notes?: string },
  actor: ActorContext,
): Promise<StatusUpdateResult> {
  return runInTransaction(async (tx) => {
    const rows = await tx.queryRead<TeamAllocationLookupRow[]>(
      `SELECT
         ta.TA_ID,
         ta.AL_ID,
         ia.IN_ID,
         ta.AllocatedTo,
         ta.CurrentStatusID,
         st.StatusName AS CurrentStatusName,
         officer_ui.AuthorityTypeID AS OfficerAuthorityTypeId,
         inc_st.StatusName AS IncidentStatusName,
         dst.StatusName AS ParentDisasterStatusName
       FROM team_allocation ta
       INNER JOIN incident_allocation ia ON ta.AL_ID = ia.AL_ID
       INNER JOIN incidents i ON ia.IN_ID = i.IN_ID
       INNER JOIN status_types inc_st ON i.StatusID = inc_st.ST_ID
       INNER JOIN status_types st ON ta.CurrentStatusID = st.ST_ID
       LEFT JOIN disaster_incidents di ON i.IN_ID = di.IN_ID
       LEFT JOIN disasters d ON di.DI_ID = d.DI_ID
       LEFT JOIN status_types dst ON d.StatusID = dst.ST_ID
       LEFT JOIN user_info officer_ui ON ia.U_ID = officer_ui.U_ID
       WHERE ta.TA_ID = ? AND i.IsDeleted = 0`,
      [teamAllocationId],
    );
    const teamAllocation = rows[0];
    if (!teamAllocation) {
      throw new HttpError(404, `Team allocation ${teamAllocationId} not found.`);
    }
    if (
      teamAllocation.IncidentStatusName &&
      isClosedStatusName(teamAllocation.IncidentStatusName)
    ) {
      throw new HttpError(
        409,
        `Incident is already ${teamAllocation.IncidentStatusName}. Team dispatch status can no longer be changed.`,
      );
    }
    if (
      teamAllocation.ParentDisasterStatusName &&
      isDisasterClosureStatusName(teamAllocation.ParentDisasterStatusName)
    ) {
      throw new HttpError(
        409,
        `Parent disaster is already ${teamAllocation.ParentDisasterStatusName}. Team dispatch status can no longer be changed.`,
      );
    }

    if (actor.role === 'Emergency_Team' && Number(teamAllocation.AllocatedTo) !== actor.userId) {
      throw new HttpError(
        403,
        'Responders can only update status for their own team assignments.',
      );
    }

    if (actor.role === 'Government_Officer') {
      if (actor.authorityTypeId === undefined) {
        throw new HttpError(403, 'Government officer account has no verified authority membership.');
      }
      if (
        teamAllocation.OfficerAuthorityTypeId === null ||
        Number(teamAllocation.OfficerAuthorityTypeId) !== actor.authorityTypeId
      ) {
        throw new HttpError(
          403,
          'Government officers can only update team assignments within their own authority.',
        );
      }
    }

    const allowedScopes: ReadonlyArray<StatusScope> =
      actor.role === 'Emergency_Team'
        ? ['Team']
        : actor.role === 'Government_Officer'
          ? ['Authorities', 'Team']
          : ['Administrator', 'Authorities', 'Team'];

    const targetStatus = await resolveActiveStatusType(tx, input.statusId, allowedScopes);
    if (Number(teamAllocation.CurrentStatusID) === targetStatus.id) {
      throw new HttpError(
        409,
        `Team allocation #${teamAllocationId} already has status "${targetStatus.name}".`,
      );
    }

    await tx.queryWrite(
      `UPDATE team_allocation
       SET CurrentStatusID = ?
       WHERE TA_ID = ?`,
      [targetStatus.id, teamAllocationId],
    );

    await tx.queryWrite(
      `INSERT INTO team_allocation_status_history (TA_ID, ST_ID, ChangedBy, Notes)
       VALUES (?, ?, ?, ?)`,
      [teamAllocationId, targetStatus.id, actor.userId, input.notes?.trim() || null],
    );

    return {
      entityType: 'team_allocation',
      entityId: teamAllocationId,
      previousStatus: teamAllocation.CurrentStatusName,
      newStatus: targetStatus.name,
      changedByUserId: actor.userId,
      changedAt: new Date().toISOString(),
      notes: input.notes?.trim() || null,
    };
  });
}
