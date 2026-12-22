import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { NewIncident } from './incident.validation';

const INITIAL_STATUS = 'Incident Recorded';

// An error with a status code, so the API can send the right response.
export class IncidentError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
  }
}

// The severity must belong to the chosen disaster type, and the type must be active.
async function checkTypeAndSeverity(incident: NewIncident): Promise<void> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT s.SL_ID
     FROM severity_levels s
     JOIN disaster_types d ON d.DT_ID = s.DT_ID
     WHERE s.SL_ID = ? AND d.DT_ID = ? AND d.Status = 1`,
    [incident.severityLevelId, incident.disasterTypeId],
  );
  if (rows.length === 0) {
    throw new IncidentError('Disaster type or severity level is not valid.', 400);
  }
}

async function getInitialStatusId(): Promise<number> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT ST_ID FROM status_types WHERE StatusName = ? AND IsActive = 1 LIMIT 1',
    [INITIAL_STATUS],
  );
  if (rows.length === 0) {
    throw new IncidentError(`Status "${INITIAL_STATUS}" is missing from the database.`, 500);
  }
  return rows[0].ST_ID as number;
}

// Saves the report and returns its new ID.
export async function createIncident(incident: NewIncident, userId: number): Promise<number> {
  await checkTypeAndSeverity(incident);
  const statusId = await getInitialStatusId();

  // The ? marks keep user input separate from the SQL, which prevents SQL injection.
  // POINT takes longitude first, then latitude.
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO incidents
       (RecordedBy, Name, Description, Location, DT_ID, SL_ID, IsDeleted, StatusID)
     VALUES (?, ?, ?, ST_SRID(POINT(?, ?), 4326), ?, ?, 0, ?)`,
    [
      userId,
      incident.name,
      incident.description,
      incident.longitude,
      incident.latitude,
      incident.disasterTypeId,
      incident.severityLevelId,
      statusId,
    ],
  );
  return result.insertId;
}

// One disaster type with its own severity levels, for the report form.
export interface DisasterTypeOption {
  id: number;
  name: string;
  severities: { id: number; name: string }[];
}

// Gets the active disaster types and their severity levels. It only reads.
export async function getReportOptions(): Promise<DisasterTypeOption[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT d.DT_ID, d.TypeName, s.SL_ID, s.Level_Name
     FROM disaster_types d
     JOIN severity_levels s ON s.DT_ID = d.DT_ID
     WHERE d.Status = 1
     ORDER BY d.TypeName, s.Level_No`,
  );

  // The database returns one row per severity, so group the rows by disaster type.
  const types = new Map<number, DisasterTypeOption>();
  for (const row of rows) {
    // Use the type if we already have it. If not, start a new one.
    const type: DisasterTypeOption = types.get(row.DT_ID) ?? {
      id: row.DT_ID,
      name: row.TypeName,
      severities: [],
    };
    type.severities.push({ id: row.SL_ID, name: row.Level_Name });
    types.set(row.DT_ID, type);
  }
  return [...types.values()];
}
