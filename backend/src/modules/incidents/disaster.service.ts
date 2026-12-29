// Creates disasters and shows their records to the admin (FR-DR-02, US-DR-005).

import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { IncidentError } from './incident.service';
import type { NewIncident } from './incident.validation';

// A disaster needs the same details as a report.
export type NewDisaster = NewIncident;

// Saves the disaster and returns its new ID.
export async function createDisaster(disaster: NewDisaster, adminId: number): Promise<number> {
  // Saves only if the severity belongs to the chosen type, and the type is active.
  // POINT takes longitude first, then latitude.
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO disasters (DisasterName, DT_ID, SL_ID, Description, Location, EventCreatedBy)
     SELECT ?, d.DT_ID, s.SL_ID, ?, ST_SRID(POINT(?, ?), 4326), ?
     FROM severity_levels s
     JOIN disaster_types d ON d.DT_ID = s.DT_ID
     WHERE s.SL_ID = ? AND d.DT_ID = ? AND d.Status = 1`,
    [
      disaster.name,
      disaster.description,
      disaster.longitude,
      disaster.latitude,
      adminId,
      disaster.severityLevelId,
      disaster.disasterTypeId,
    ],
  );
  if (result.affectedRows === 0) {
    throw new IncidentError('Disaster type or severity level is not valid.', 400);
  }
  return result.insertId;
}

// One disaster in the admin's list.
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

// The same columns are needed for the list and for one disaster, so they are written once.
// "Z" marks the time as UTC, because the database saves UTC.
const RECORD_QUERY = `
  SELECT d.DI_ID AS id, d.DisasterName AS name, d.Description AS description,
         d.DT_ID AS typeId, t.TypeName AS type, d.SL_ID AS severityId, s.Level_Name AS severity,
                  ST_Y(ST_SRID(d.Location, 0)) AS latitude, ST_X(ST_SRID(d.Location, 0)) AS longitude,
         DATE_FORMAT(d.EventCreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
         (SELECT COUNT(*) FROM disaster_incidents di WHERE di.DI_ID = d.DI_ID) AS reportCount
  FROM disasters d
  JOIN disaster_types t ON t.DT_ID = d.DT_ID
  JOIN severity_levels s ON s.SL_ID = d.SL_ID`;

// Gets all the disasters, newest first.
export async function getDisasters(): Promise<DisasterRecord[]> {
  const [rows] = await pool.query<(DisasterRecord & RowDataPacket)[]>(
    `${RECORD_QUERY} ORDER BY d.EventCreatedAt DESC, d.DI_ID DESC`,
  );
  return rows;
}

// A report that belongs to a disaster.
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

// Gets one disaster together with its reports (US-DR-005).
export async function getDisaster(disasterId: number): Promise<DisasterDetails> {
  const [disasters] = await pool.query<(DisasterRecord & RowDataPacket)[]>(
    `${RECORD_QUERY} WHERE d.DI_ID = ?`,
    [disasterId],
  );
  if (disasters.length === 0) {
    throw new IncidentError('This disaster was not found.', 404);
  }

  const [reports] = await pool.query<(LinkedReport & RowDataPacket)[]>(
    `SELECT i.IN_ID AS id, i.Name AS name, i.Description AS description,
            t.TypeName AS type, s.Level_Name AS severity,
            DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS reportedAt
     FROM disaster_incidents di
     JOIN incidents i ON i.IN_ID = di.IN_ID
     JOIN disaster_types t ON t.DT_ID = i.DT_ID
     JOIN severity_levels s ON s.SL_ID = i.SL_ID
     WHERE di.DI_ID = ?
     ORDER BY i.RecordedAt DESC`,
    [disasterId],
  );
  return { ...disasters[0], reports };
}

// Saves the admin's changes to a disaster (US-DR-005).
export async function updateDisaster(disasterId: number, changes: NewDisaster): Promise<void> {
  await getDisaster(disasterId); // Stops here with an error if the disaster does not exist

  // Saves only if the severity belongs to the chosen type.
  // The type must be active, unless the disaster already uses it.
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE disasters d
     JOIN severity_levels s ON s.SL_ID = ?
     JOIN disaster_types t ON t.DT_ID = s.DT_ID AND (t.Status = 1 OR t.DT_ID = d.DT_ID)
     SET d.DisasterName = ?, d.Description = ?, d.DT_ID = t.DT_ID, d.SL_ID = s.SL_ID,
         d.Location = ST_SRID(POINT(?, ?), 4326)
     WHERE d.DI_ID = ? AND t.DT_ID = ?`,
    [
      changes.severityLevelId,
      changes.name,
      changes.description,
      changes.longitude,
      changes.latitude,
      disasterId,
      changes.disasterTypeId,
    ],
  );
  if (result.affectedRows === 0) {
    throw new IncidentError('Disaster type or severity level is not valid.', 400);
  }
}

// Moves a report to another disaster, for example when it was linked to the wrong one.
export async function moveReport(
  reportId: number,
  disasterId: number,
  adminId: number,
): Promise<void> {
  await getDisaster(disasterId); // Stops here with an error if the disaster does not exist

  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE disaster_incidents
     SET DI_ID = ?, AttachedBy = ?, AttachedAt = CURRENT_TIMESTAMP
     WHERE IN_ID = ? AND DI_ID <> ?`,
    [disasterId, adminId, reportId, disasterId],
  );
  if (result.affectedRows === 0) {
    throw new IncidentError('This report is not verified yet, or it is already there.', 409);
  }
}
