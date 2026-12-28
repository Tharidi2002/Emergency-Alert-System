import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { LocationConsentRequest } from './location.validation';

export interface LocationConsent extends RowDataPacket {
  consentGranted: number;
  consentAt: Date;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  source: string | null;
}

export async function findLocationConsent(userId: number): Promise<LocationConsent | null> {
  const [rows] = await pool.query<LocationConsent[]>(
    `SELECT ulc.ConsentGranted AS consentGranted,
            ulc.ConsentAt AS consentAt,
            ST_Y(ul.Location) AS latitude,
            ST_X(ul.Location) AS longitude,
            ul.AccuracyMeters AS accuracyMeters,
            ul.LocationSource AS source
     FROM user_location_consent ulc
     LEFT JOIN user_location ul ON ul.U_ID = ulc.U_ID
     WHERE ulc.U_ID = ?
     ORDER BY ulc.ConsentAt DESC, ulc.ULC_ID DESC
     LIMIT 1`,
    [userId],
  );

  return rows[0] ?? null;
}

export async function saveLocationConsent(
  userId: number,
  data: LocationConsentRequest,
): Promise<void> {
  const connection: PoolConnection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    await connection.execute<ResultSetHeader>(
      `INSERT INTO user_location_consent
        (U_ID, ConsentGranted, ConsentAt, WithdrawnAt, ConsentVersion)
       VALUES (?, ?, CURRENT_TIMESTAMP, ?, '1.0')`,
      [userId, data.consentGranted ? 1 : 0, data.consentGranted ? null : new Date()],
    );

    if (data.consentGranted) {
      await connection.execute<ResultSetHeader>(
        `INSERT INTO user_location
          (U_ID, Location, RecordedAt, AccuracyMeters, LocationSource)
         VALUES (?, POINT(?, ?), CURRENT_TIMESTAMP, ?, ?)`,
        [
          userId,
          data.longitude as number,
          data.latitude as number,
          data.accuracyMeters ?? null,
          data.source ?? 'Manual',
        ],
      );
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
