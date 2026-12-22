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
