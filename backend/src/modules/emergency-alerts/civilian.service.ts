// Finds the civilians who are close to a disaster

import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';

// An error with a status code, so the API can send the right response.
export class AlertError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
  }
}

// Gets the alert distance in meters.
// The admin's own distance for this disaster is used first (BR-06).
export async function getAlertRadius(disasterId: number): Promise<number> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT d.Location IS NOT NULL AS hasLocation,
                        COALESCE(d.NotificationRadiusOverrideMeters,
              (SELECT c.RadiusMeters
               FROM notification_radius_config c
               WHERE c.DT_ID = d.DT_ID AND c.SL_ID = d.SL_ID AND c.IsActive = 1
               ORDER BY c.UpdatedAt DESC, c.NRC_ID DESC
               LIMIT 1)) AS radius
     FROM disasters d
     WHERE d.DI_ID = ?`,
    [disasterId],
  );
  if (rows.length === 0) {
    throw new AlertError('This disaster was not found.', 404);
  }
  if (!rows[0].hasLocation) {
    throw new AlertError('This disaster has no location.', 409);
  }
  if (rows[0].radius === null) {
    throw new AlertError('No alert distance is set for this disaster type and severity.', 409);
  }
  return rows[0].radius as number;
}

// Returns the user IDs of the civilians inside the alert distance.
export async function findNearbyCivilians(
  disasterId: number,
  radiusMeters: number,
): Promise<number[]> {
  // 1. "consent" finds each person's latest answer about live tracking.
  // 2. "places" puts each person's allowed locations in order, newest first.
  //    GPS is allowed only with permission. A location chosen by hand is always allowed.
  // 3. The last part keeps the newest location, and checks if it is close enough.
  // A civilian with no allowed location is never in the list, so nothing is guessed.
  const [rows] = await pool.query<RowDataPacket[]>(
    `WITH consent AS (
       SELECT U_ID, ConsentGranted = 1 AND WithdrawnAt IS NULL AS allowed,
              ROW_NUMBER() OVER (PARTITION BY U_ID ORDER BY ConsentAt DESC, ULC_ID DESC) AS position
       FROM user_location_consent
     ),
     places AS (
       SELECT l.U_ID, l.Location,
              ROW_NUMBER() OVER (PARTITION BY l.U_ID ORDER BY l.RecordedAt DESC, l.LC_ID DESC) AS position
       FROM user_location l
       LEFT JOIN consent c ON c.U_ID = l.U_ID AND c.position = 1
       WHERE l.LocationSource = 'Manual' OR c.allowed = 1
     )
     SELECT u.U_ID AS id
     FROM places p
     JOIN users u ON u.U_ID = p.U_ID AND u.IsDeleted = 0
     JOIN user_info i ON i.U_ID = u.U_ID AND i.UserType = 'Civilian'
     JOIN disasters d ON d.DI_ID = ?
     WHERE p.position = 1
       AND ST_Distance_Sphere(ST_SRID(p.Location, 4326), ST_SRID(d.Location, 4326)) <= ?
     ORDER BY u.U_ID`,
    [disasterId, radiusMeters],
  );
  return rows.map((row) => row.id as number);
}
