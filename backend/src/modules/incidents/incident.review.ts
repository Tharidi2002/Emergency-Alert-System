// The admin's decision on a new report: verify it or reject it.

import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { IncidentError } from './incident.service';

// If the leader chooses other names, change them only here.
const NEW_STATUS = 'Incident Recorded';
const VERIFIED_STATUS = 'Verified';
const REJECTED_STATUS = 'Rejected';

// A verified report becomes a new disaster, or joins one that already exists.
export type Classification =
  | { kind: 'new'; disasterName: string; severityLevelId: number }
  | { kind: 'existing'; disasterId: number };

async function getStatusId(name: string): Promise<number> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT ST_ID FROM status_types WHERE StatusName = ? AND IsActive = 1 LIMIT 1',
    [name],
  );
  if (rows.length === 0) {
    throw new IncidentError(`Status "${name}" is missing from the database.`, 500);
  }
  return rows[0].ST_ID as number;
}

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

// Changes the status of a new report and records who did it and when.
async function changeStatus(
  connection: PoolConnection,
  incidentId: number,
  statusName: string,
  adminId: number,
  reason: string | null,
): Promise<void> {
  const newStatusId = await getStatusId(NEW_STATUS);
  const nextStatusId = await getStatusId(statusName);

  // Only a new report can be changed, so it cannot be processed twice.
  const [result] = await connection.query<ResultSetHeader>(
    `UPDATE incidents SET StatusID = ?, DeleteReason = ?
     WHERE IN_ID = ? AND StatusID = ? AND IsDeleted = 0`,
    [nextStatusId, reason, incidentId, newStatusId],
  );
  if (result.affectedRows === 0) {
    throw new IncidentError('This report was not found or was already processed.', 409);
  }

  // The database adds the date and time by itself.
  await connection.query('INSERT INTO incident_status (IN_ID, ST_ID, ChangedBy) VALUES (?, ?, ?)', [
    incidentId,
    nextStatusId,
    adminId,
  ]);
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

// Verifies a report, links it to a disaster, and returns the disaster ID.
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
    await changeStatus(connection, incidentId, VERIFIED_STATUS, adminId, null);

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
    await connection.query(
      'INSERT INTO disaster_incidents (DI_ID, IN_ID, AttachedBy) VALUES (?, ?, ?)',
      [disasterId, incidentId, adminId],
    );
    return disasterId;
  });
}

// Rejects a report and saves the reason, who did it and when.
export async function rejectIncident(
  incidentId: number,
  reason: string,
  adminId: number,
): Promise<void> {
  if (reason.trim() === '') {
    throw new IncidentError('Please give a reason for rejecting this report.', 400);
  }
  await inTransaction((connection) =>
    changeStatus(connection, incidentId, REJECTED_STATUS, adminId, reason.trim()),
  );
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
