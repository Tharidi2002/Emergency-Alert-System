// The admin's decision on a new report.

import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { IncidentError } from './incident.service';

// If the leader chooses other names, change them only here.
const NEW_STATUS = 'Incident Recorded';
const REJECTED_STATUS = 'Rejected';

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

// Rejects a report and saves the reason, who did it and when.
export async function rejectIncident(
  incidentId: number,
  reason: string,
  adminId: number,
): Promise<void> {
  if (reason.trim() === '') {
    throw new IncidentError('Please give a reason for rejecting this report.', 400);
  }

  const newStatusId = await getStatusId(NEW_STATUS);
  const rejectedStatusId = await getStatusId(REJECTED_STATUS);

  // A transaction saves both changes together, or neither if something fails.
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Only a new report can be rejected, so it cannot be processed twice.
    const [result] = await connection.query<ResultSetHeader>(
      `UPDATE incidents SET StatusID = ?, DeleteReason = ?
       WHERE IN_ID = ? AND StatusID = ? AND IsDeleted = 0`,
      [rejectedStatusId, reason.trim(), incidentId, newStatusId],
    );
    if (result.affectedRows === 0) {
      throw new IncidentError('This report was not found or was already processed.', 409);
    }

    // The database adds the date and time by itself.
    await connection.query(
      'INSERT INTO incident_status (IN_ID, ST_ID, ChangedBy) VALUES (?, ?, ?)',
      [incidentId, rejectedStatusId, adminId],
    );

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
