// The admin's decision on a new report.

import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { IncidentError } from './incident.service';

const NEW_STATUS = 'Incident Recorded';

// A verified report becomes a new disaster, or joins one that already exists.
export type Classification =
  | { kind: 'new'; disasterName: string; severityLevelId: number }
  | { kind: 'existing'; disasterId: number };

// A transaction saves all the changes together, or none if something fails.
async function inTransaction<T>(work: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Makes sure the report is still new, so it cannot be processed twice.
async function checkReportIsNew(connection: PoolConnection, incidentId: number): Promise<void> {
  // FOR UPDATE makes a second admin wait until the first one is finished.
  const [reports] = await connection.query<RowDataPacket[]>(
    `SELECT i.IN_ID
     FROM incidents i
     JOIN status_types st ON st.ST_ID = i.StatusID
     WHERE i.IN_ID = ? AND i.IsDeleted = 0 AND st.StatusName = ?
     FOR UPDATE OF i`,
    [incidentId, NEW_STATUS],
  );
  // A report that is linked to a disaster was already accepted.
  const [links] = await connection.query<RowDataPacket[]>(
    'SELECT DIL_ID FROM disaster_incidents WHERE IN_ID = ? FOR SHARE',
    [incidentId],
  );
  if (reports.length === 0 || links.length > 0) {
    throw new IncidentError('This report was not found or was already processed.', 409);
  }
}

// Creates a disaster using the type, description and location of the report.
async function createDisaster(
  connection: PoolConnection,
  incidentId: number,
  disasterName: string,
  severityLevelId: number,
  adminId: number,
): Promise<number> {
  const [result] = await connection.query<ResultSetHeader>(
    `INSERT INTO disasters (DisasterName, DT_ID, SL_ID, Description, Location, EventCreatedBy)
     SELECT ?, i.DT_ID, s.SL_ID, i.Description, i.Location, ?
     FROM incidents i
     JOIN severity_levels s ON s.DT_ID = i.DT_ID AND s.SL_ID = ?
     WHERE i.IN_ID = ?`,
    [disasterName, adminId, severityLevelId, incidentId],
  );
  if (result.affectedRows === 0) {
    throw new IncidentError('Please choose a valid severity for the disaster.', 400);
  }
  return result.insertId;
}

async function checkDisasterExists(connection: PoolConnection, disasterId: number): Promise<void> {
  const [rows] = await connection.query<RowDataPacket[]>(
    'SELECT DI_ID FROM disasters WHERE DI_ID = ?',
    [disasterId],
  );
  if (rows.length === 0) {
    throw new IncidentError('The chosen disaster was not found.', 404);
  }
}

// Accepts a report by linking it to a disaster, and returns the disaster ID.
export async function verifyIncident(
  incidentId: number,
  choice: Classification,
  adminId: number,
): Promise<number> {
  const disasterName = choice.kind === 'new' ? choice.disasterName.trim() : '';
  if (choice.kind === 'new' && (disasterName === '' || disasterName.length > 120)) {
    throw new IncidentError('The disaster name must have 1 to 120 characters.', 400);
  }

  return inTransaction(async (connection) => {
    await checkReportIsNew(connection, incidentId);

    let disasterId: number;
    if (choice.kind === 'new') {
      disasterId = await createDisaster(
        connection,
        incidentId,
        disasterName,
        choice.severityLevelId,
        adminId,
      );
    } else {
      disasterId = choice.disasterId;
      await checkDisasterExists(connection, disasterId);
    }

    // Every verified incident must belong to a disaster (BR-04).
    // This also saves which admin accepted it and when.
    await connection.query(
      'INSERT INTO disaster_incidents (DI_ID, IN_ID, AttachedBy) VALUES (?, ?, ?)',
      [disasterId, incidentId, adminId],
    );
    return disasterId;
  });
}

// A disaster the admin can link a report to.
export interface DisasterChoice {
  id: number;
  name: string;
  type: string;
}

// Gets the existing disasters, newest first. It only reads.
export async function getDisasterChoices(): Promise<DisasterChoice[]> {
  const [rows] = await pool.query<(DisasterChoice & RowDataPacket)[]>(
    `SELECT d.DI_ID AS id, d.DisasterName AS name, t.TypeName AS type
     FROM disasters d
     JOIN disaster_types t ON t.DT_ID = d.DT_ID
     ORDER BY d.EventCreatedAt DESC, d.DI_ID DESC`,
  );
  return rows;
}

// Rejects a report. It stays in the database and is shown as "Rejected".
export async function rejectIncident(
  incidentId: number,
  reason: string,
  adminId: number,
): Promise<void> {
  // A reason is required (US-DR-004).
  if (reason.trim() === '') {
    throw new IncidentError('Please give a reason for rejecting this report.', 400);
  }

  await inTransaction(async (connection) => {
    await checkReportIsNew(connection, incidentId);
    // Saves the reason, who rejected it and when, in columns that already exist.
    await connection.query(
      `UPDATE incidents
       SET IsDeleted = 1, DeletedAt = NOW(), DeleteReason = ?, ViewedBy = ?, ViewedAt = NOW()
       WHERE IN_ID = ?`,
      [reason.trim(), adminId, incidentId],
    );
  });
}
