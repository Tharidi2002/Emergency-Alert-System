// Disasters that an admin creates without a report (FR-DR-02, US-DR-005).

import type { ResultSetHeader } from 'mysql2/promise';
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
