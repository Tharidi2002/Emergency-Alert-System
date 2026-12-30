// Makes the emergency alert for the civilians near a disaster (US-AN-003).

import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { buildAlertMessage, type AlertDetails } from './alert.message';
import { AlertError, findNearbyCivilians, getAlertRadius } from './civilian.service';
import { deliverAlert } from './delivery.service';
import { getReadAlertIds } from './read.service';

// What happened, in words the admin can understand.
export interface AlertResult {
  saved: boolean;
  civilians: number;
  message: string;
}

async function getAlertDetails(disasterId: number): Promise<AlertDetails> {
  // ST_SRID(..., 0) lets us read a location in either of the team's two formats.
  const [rows] = await pool.query<(AlertDetails & RowDataPacket)[]>(
    `SELECT d.DisasterName AS name, t.TypeName AS type, s.Level_Name AS severity,
            ST_Y(ST_SRID(d.Location, 0)) AS latitude, ST_X(ST_SRID(d.Location, 0)) AS longitude
     FROM disasters d
     JOIN disaster_types t ON t.DT_ID = d.DT_ID
     JOIN severity_levels s ON s.SL_ID = d.SL_ID
     WHERE d.DI_ID = ?`,
    [disasterId],
  );
  return rows[0];
}

// Saves the alert once for each disaster. Returns its ID, or null if it was already saved.
async function saveAlertOnce(
  disasterId: number,
  message: string,
  adminId: number,
): Promise<number | null> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // Locks the disaster, so two admins at the same moment cannot both make the alert.
    await connection.query('SELECT DI_ID FROM disasters WHERE DI_ID = ? FOR UPDATE', [disasterId]);
    const [alerts] = await connection.query<RowDataPacket[]>(
      `SELECT NF_ID FROM notifications WHERE DI_ID = ? AND Event = 'Disaster_Alert' LIMIT 1`,
      [disasterId],
    );
    if (alerts.length > 0) {
      await connection.rollback();
      return null;
    }

    const [result] = await connection.query<ResultSetHeader>(
      `INSERT INTO notifications (CreatedBy, Message, Event, DI_ID)
       VALUES (?, ?, 'Disaster_Alert', ?)`,
      [adminId, message, disasterId],
    );
    await connection.query(
      `INSERT INTO notification_user_types (NF_ID, UserType) VALUES (?, 'Civilian')`,
      [result.insertId],
    );
    await connection.commit();
    return result.insertId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Alerts the civilians near a disaster. A verified report starts this (BR-05).
// It never throws an error, because the report is already verified and must stay verified.
export async function alertCivilians(disasterId: number, adminId: number): Promise<AlertResult> {
  try {
    const radius = await getAlertRadius(disasterId);
    const civilians = await findNearbyCivilians(disasterId, radius);
    if (civilians.length === 0) {
      return { saved: false, civilians: 0, message: 'No civilians are near this disaster.' };
    }

    const message = buildAlertMessage(await getAlertDetails(disasterId));
    const alertId = await saveAlertOnce(disasterId, message, adminId);
    if (alertId === null) {
      return { saved: false, civilians: 0, message: 'This disaster already has an alert.' };
    }
    // Not waiting here, so a slow Firebase does not keep the admin waiting.
    void deliverAlert({ id: alertId, disasterId, message }, civilians, adminId).catch((error) => {
      // The alert is saved, so the civilian still sees it inside the app.
      console.error(`Could not deliver alert ${alertId}:`, error);
    });
    return {
      saved: true,
      civilians: civilians.length,
      message: `Alert saved for civilians nearby: ${civilians.length}.`,
    };
  } catch (error) {
    if (error instanceof AlertError) {
      return { saved: false, civilians: 0, message: error.message };
    }
    console.error(`Could not alert the civilians near disaster ${disasterId}:`, error);
    return { saved: false, civilians: 0, message: 'The alert could not be saved.' };
  }
}

// One alert, as the civilian sees it.
export interface CivilianAlert {
  id: number;
  message: string;
  createdAt: string;
}

// Gets the unread alerts of the last 7 days for one civilian, newest first.
// Only alerts for disasters near this person are sent, so nobody is worried for no reason.
export async function getAlertsForCivilian(userId: number): Promise<CivilianAlert[]> {
  // "Z" marks the time as UTC, because the database saves UTC.
  const [rows] = await pool.query<(CivilianAlert & { disasterId: number } & RowDataPacket)[]>(
    `SELECT NF_ID AS id, DI_ID AS disasterId, Message AS message,
            DATE_FORMAT(CreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS createdAt
     FROM notifications
     WHERE Event = 'Disaster_Alert' AND DI_ID IS NOT NULL
       AND CreatedAt > NOW() - INTERVAL 7 DAY
     ORDER BY NF_ID DESC`,
  );

  const readIds = await getReadAlertIds(userId);
  const alerts: CivilianAlert[] = [];
  for (const { id, disasterId, message, createdAt } of rows) {
    if (readIds.has(id)) continue; // OK was already pressed for this one
    try {
      const radius = await getAlertRadius(disasterId);
      const civilians = await findNearbyCivilians(disasterId, radius);
      if (civilians.includes(userId)) alerts.push({ id, message, createdAt });
    } catch (error) {
      // One disaster without a distance or location must not hide the other alerts.
      if (!(error instanceof AlertError)) throw error;
    }
  }
  return alerts;
}
