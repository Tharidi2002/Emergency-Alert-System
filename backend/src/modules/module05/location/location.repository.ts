import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../../config/db';
import type { LocationConsentRequest } from './location.validation';

export interface LocationConsent extends RowDataPacket {
  consentGranted: number;
  consentAt: Date;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  source: string | null;
}

export interface ResponseTeamLocation extends RowDataPacket {
  teamId: number;
  teamUsername: string;
  latitude: number;
  longitude: number;
  lastUpdatedAt: Date;
  isOutdated: number;
}

export interface EmergencyLocationMarker {
  markerId: number;
  disasterId: number;
  name: string;
  description: string | null;
  type: string;
  latitude: number;
  longitude: number;
  updatedAt: Date;
}

export interface EmergencyRoute {
  routeId: number;
  disasterId: number;
  name: string;
  coordinates: Array<{ latitude: number; longitude: number }>;
  updatedAt: Date;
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
     LEFT JOIN user_location ul
       ON ul.LC_ID = (
         SELECT latest.LC_ID
         FROM user_location latest
         WHERE latest.U_ID = ulc.U_ID
         ORDER BY latest.RecordedAt DESC, latest.LC_ID DESC
         LIMIT 1
       )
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

    if (data.latitude !== undefined && data.longitude !== undefined && data.source !== undefined) {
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

export async function saveLocationUpdate(
  userId: number,
  data: Pick<LocationConsentRequest, 'latitude' | 'longitude' | 'accuracyMeters' | 'source'>,
): Promise<void> {
  await pool.query<ResultSetHeader>(
    `INSERT INTO user_location
      (U_ID, Location, RecordedAt, AccuracyMeters, LocationSource)
     VALUES (?, POINT(?, ?), CURRENT_TIMESTAMP, ?, ?)`,
    [userId, data.longitude, data.latitude, data.accuracyMeters ?? null, data.source],
  );
}

export async function hasEnabledLocationSharing(userId: number): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ConsentGranted AS consentGranted
     FROM user_location_consent
     WHERE U_ID = ?
     ORDER BY ConsentAt DESC, ULC_ID DESC
     LIMIT 1`,
    [userId],
  );

  return rows[0]?.consentGranted === 1;
}

export async function findResponseTeamLocations(
  authorityTypeId: number,
): Promise<ResponseTeamLocation[]> {
  const [rows] = await pool.query<ResponseTeamLocation[]>(
    `SELECT responder.U_ID AS teamId,
            responder.Username AS teamUsername,
            ST_Y(location.Location) AS latitude,
            ST_X(location.Location) AS longitude,
            location.RecordedAt AS lastUpdatedAt,
            CASE
              WHEN location.RecordedAt < CURRENT_TIMESTAMP - INTERVAL 5 MINUTE THEN 1
              ELSE 0
            END AS isOutdated
     FROM users responder
     INNER JOIN user_info responder_info
       ON responder_info.U_ID = responder.U_ID
     INNER JOIN user_location_consent latest_consent
       ON latest_consent.ULC_ID = (
         SELECT consent.ULC_ID
         FROM user_location_consent consent
         WHERE consent.U_ID = responder.U_ID
         ORDER BY consent.ConsentAt DESC, consent.ULC_ID DESC
         LIMIT 1
       )
     INNER JOIN user_location location
       ON location.LC_ID = (
         SELECT latest_location.LC_ID
         FROM user_location latest_location
         WHERE latest_location.U_ID = responder.U_ID
         ORDER BY latest_location.RecordedAt DESC, latest_location.LC_ID DESC
         LIMIT 1
       )
     WHERE responder_info.UserType = 'Emergency_Team'
       AND responder_info.AuthorityTypeID = ?
       AND latest_consent.ConsentGranted = 1
     ORDER BY location.RecordedAt DESC`,
    [authorityTypeId],
  );

  return rows;
}

export async function findEmergencyLocations(disasterId?: number): Promise<{
  markers: EmergencyLocationMarker[];
  routes: EmergencyRoute[];
}> {
  const filter = disasterId === undefined ? '' : 'AND disaster_link.DI_ID = ?';
  const parameters = disasterId === undefined ? [] : [disasterId];
  const [markerRows] = await pool.query<(EmergencyLocationMarker & RowDataPacket)[]>(
    `SELECT nearby.NB_ID AS markerId,
            disaster_link.DI_ID AS disasterId,
            nearby.LocationName AS name,
            nearby.Description AS description,
            nearby.Loc_Type AS type,
            ST_Y(nearby.Location) AS latitude,
            ST_X(nearby.Location) AS longitude,
            nearby.AddedAt AS updatedAt
     FROM incident_nearby nearby
     INNER JOIN disaster_incidents disaster_link ON disaster_link.IN_ID = nearby.IN_ID
     WHERE 1 = 1 ${filter}
     ORDER BY nearby.AddedAt DESC`,
    parameters,
  );

  const routeFilter = disasterId === undefined ? '' : 'AND routes.DI_ID = ?';
  const [routeRows] = await pool.query<(EmergencyRoute & RowDataPacket & { routeGeometry: string })[]>(
    `SELECT routes.DR_ID AS routeId,
            routes.DI_ID AS disasterId,
            routes.route_name AS name,
            ST_AsGeoJSON(routes.route) AS routeGeometry,
            routes.AddedAt AS updatedAt
     FROM disaster_routes routes
     WHERE routes.is_aval = 1 ${routeFilter}
     ORDER BY routes.AddedAt DESC`,
    disasterId === undefined ? [] : [disasterId],
  );

  const routes = routeRows.map((route) => {
    const geometry = JSON.parse(route.routeGeometry) as { coordinates: number[][] };
    return {
      routeId: route.routeId,
      disasterId: route.disasterId,
      name: route.name,
      coordinates: geometry.coordinates.map(([longitude, latitude]) => ({ latitude, longitude })),
      updatedAt: route.updatedAt,
    } satisfies EmergencyRoute;
  });

  return { markers: markerRows, routes };
}
