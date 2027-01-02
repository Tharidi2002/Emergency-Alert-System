import type { PoolConnection } from 'mysql2/promise';
import type { ExecuteValues } from 'mysql2';
import mysql from 'mysql2/promise';
import { executeDatabaseQuery, withDatabaseTransaction } from '../../config/db';
import type { UserRole } from '../../middlewares/roleContext';
import { notificationAudiences } from './communication.types';
import type {
  AnnouncementReadResponse,
  AnnouncementResponse,
  ChatMessageResponse,
  ChatRoomResponse,
  DevicePlatform,
  DeviceResponse,
  NotificationAudience,
  NotificationEvent,
  NotificationResponse,
  NotificationUserRole,
} from './communication.types';
import {
  CommunicationReferenceNotFoundError,
  DeviceNotFoundError,
  DeviceTokenAlreadyRegisteredError,
  parsePositiveId,
} from './communication.validation';

export type DatabaseId = number | string;
export type DatabaseDateTime = Date | string;

export interface ChatRoomRow {
  DCI_ID: DatabaseId;
  DI_ID: DatabaseId;
  StartedAt: DatabaseDateTime;
  EndedAt: DatabaseDateTime | null;
}

export interface ChatMessageRow {
  DC_ID: DatabaseId;
  DCI_ID: DatabaseId;
  SentBy: DatabaseId;
  SentAt: DatabaseDateTime;
  Message: string;
}

export interface AnnouncementRow {
  AN_ID: DatabaseId;
  CreatedBy: DatabaseId;
  CreatedAt: DatabaseDateTime;
  Title: string | null;
  Message: string;
  IsActive: number | boolean;
  ExpiresAt: DatabaseDateTime | null;
}

export interface AnnouncementReadRow {
  AN_ID: DatabaseId;
  U_ID: DatabaseId;
  ReadAt: DatabaseDateTime;
}

export interface AnnouncementReadEligibilityRow {
  AN_ID: DatabaseId;
  IsActive: number | boolean;
  IsUnexpired: number | boolean;
}

export interface NotificationRow {
  NF_ID: DatabaseId;
  CreatedBy: DatabaseId;
  CreatedAt: DatabaseDateTime;
  Message: string;
  Event: NotificationEvent;
  AN_ID: DatabaseId | null;
  DI_ID: DatabaseId | null;
  IN_ID: DatabaseId | null;
}

export interface NotificationListRow extends NotificationRow {
  AudienceTypes: string | null;
}

export interface CreateNotificationRecord {
  createdBy: number;
  message: string;
  event: NotificationEvent;
  anId: number | null;
  diId: number | null;
  inId: number | null;
  audiences: NotificationAudience[];
}

export interface DeviceRow {
  UD_ID: DatabaseId;
  U_ID: DatabaseId;
  DeviceToken: string;
  Platform: DevicePlatform;
  IsActive: number | boolean;
  CreatedAt: DatabaseDateTime;
  LastSeenAt: DatabaseDateTime;
}

type MysqlRow<T> = T & mysql.RowDataPacket;

export class CommunicationRepositoryError extends Error {
  readonly statusCode = 500;
  readonly code = 'COMMUNICATION_DATA_ACCESS_FAILED';

  constructor() {
    super('Communication data operation failed.');
    this.name = 'CommunicationRepositoryError';
  }
}

function mapDatabaseId(value: DatabaseId): number {
  // Avoid silently rounding a BIGINT that JavaScript cannot represent exactly.
  const id = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(id) || id < 0) {
    throw new CommunicationRepositoryError();
  }
  return id;
}

function mapDateTime(value: DatabaseDateTime): string {
  if (value instanceof Date && !Number.isFinite(value.getTime())) {
    throw new CommunicationRepositoryError();
  }
  const dateTime = value instanceof Date ? value.toISOString() : value.replace(' ', 'T');
  if (!Number.isFinite(Date.parse(dateTime))) {
    throw new CommunicationRepositoryError();
  }
  return dateTime;
}

export function mapChatRoomRow(row: ChatRoomRow): ChatRoomResponse {
  return {
    dciId: mapDatabaseId(row.DCI_ID),
    diId: mapDatabaseId(row.DI_ID),
    startedAt: mapDateTime(row.StartedAt),
    endedAt: row.EndedAt === null ? null : mapDateTime(row.EndedAt),
  };
}

export function mapChatMessageRow(row: ChatMessageRow): ChatMessageResponse {
  return {
    dcId: mapDatabaseId(row.DC_ID),
    dciId: mapDatabaseId(row.DCI_ID),
    sentBy: mapDatabaseId(row.SentBy),
    sentAt: mapDateTime(row.SentAt),
    message: row.Message,
  };
}

export function mapAnnouncementRow(row: AnnouncementRow): AnnouncementResponse {
  return {
    anId: mapDatabaseId(row.AN_ID),
    createdBy: mapDatabaseId(row.CreatedBy),
    createdAt: mapDateTime(row.CreatedAt),
    title: row.Title,
    message: row.Message,
    isActive: Boolean(row.IsActive),
    expiresAt: row.ExpiresAt === null ? null : mapDateTime(row.ExpiresAt),
  };
}

export function mapAnnouncementReadRow(row: AnnouncementReadRow): AnnouncementReadResponse {
  return {
    anId: mapDatabaseId(row.AN_ID),
    uId: mapDatabaseId(row.U_ID),
    readAt: mapDateTime(row.ReadAt),
  };
}

export function mapNotificationRow(
  row: NotificationRow,
  audiences: NotificationAudience[],
): NotificationResponse {
  return {
    nfId: mapDatabaseId(row.NF_ID),
    createdBy: mapDatabaseId(row.CreatedBy),
    createdAt: mapDateTime(row.CreatedAt),
    message: row.Message,
    event: row.Event,
    anId: row.AN_ID === null ? null : mapDatabaseId(row.AN_ID),
    diId: row.DI_ID === null ? null : mapDatabaseId(row.DI_ID),
    inId: row.IN_ID === null ? null : mapDatabaseId(row.IN_ID),
    audiences,
  };
}

// DeviceToken is stored internally but is deliberately omitted from public responses.
export function mapDeviceRow(row: DeviceRow): DeviceResponse {
  return {
    udId: mapDatabaseId(row.UD_ID),
    uId: mapDatabaseId(row.U_ID),
    platform: row.Platform,
    isActive: Boolean(row.IsActive),
    createdAt: mapDateTime(row.CreatedAt),
    lastSeenAt: mapDateTime(row.LastSeenAt),
  };
}

export async function queryCommunicationDatabase<T extends import('mysql2/promise').QueryResult>(
  sql: string,
  values: readonly ExecuteValues[] = [],
): Promise<T> {
  try {
    return await executeDatabaseQuery<T>(sql, values);
  } catch {
    // Keep driver messages and SQL details out of the public M08 error contract.
    throw new CommunicationRepositoryError();
  }
}

export function withCommunicationTransaction<T>(
  operation: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  return withDatabaseTransaction(operation);
}

async function executeNotificationTransactionQuery<
  T extends import('mysql2/promise').QueryResult,
>(
  connection: PoolConnection,
  sql: string,
  values: readonly ExecuteValues[] = [],
): Promise<T> {
  try {
    const [result] = await connection.execute<T>(sql, [...values]);
    return result;
  } catch {
    // Let the transaction helper roll back while keeping driver details out of API errors.
    throw new CommunicationRepositoryError();
  }
}

export async function insertNotificationWithAudiences(
  notification: CreateNotificationRecord,
): Promise<NotificationResponse> {
  const createdBy = parsePositiveId(notification.createdBy);
  if (notification.audiences.length === 0) {
    throw new CommunicationRepositoryError();
  }

  try {
    return await withCommunicationTransaction(async (connection) => {
      // Keep the notification and all audience rows in one transaction to prevent partial targets.
      const insertResult = await executeNotificationTransactionQuery<mysql.ResultSetHeader>(
        connection,
        'INSERT INTO notifications (CreatedBy, Message, Event, AN_ID, DI_ID, IN_ID) VALUES (?, ?, ?, ?, ?, ?)',
        [
          createdBy,
          notification.message,
          notification.event,
          notification.anId,
          notification.diId,
          notification.inId,
        ],
      );
      const notificationId = mapDatabaseId(insertResult.insertId);
      if (notificationId < 1) {
        throw new CommunicationRepositoryError();
      }

      for (const audience of notification.audiences) {
        await executeNotificationTransactionQuery<mysql.ResultSetHeader>(
          connection,
          'INSERT INTO notification_user_types (NF_ID, UserType) VALUES (?, ?)',
          [notificationId, audience],
        );
      }

      const rows = await executeNotificationTransactionQuery<MysqlRow<NotificationRow>[]>(
        connection,
        'SELECT NF_ID, CreatedBy, CreatedAt, Message, Event, AN_ID, DI_ID, IN_ID FROM notifications WHERE NF_ID = ? LIMIT 1',
        [notificationId],
      );
      if (!rows[0]) {
        throw new CommunicationRepositoryError();
      }

      return mapNotificationRow(rows[0], notification.audiences);
    });
  } catch (error) {
    if (error instanceof CommunicationRepositoryError) {
      throw error;
    }
    throw new CommunicationRepositoryError();
  }
}

export async function findNotificationUserRole(
  userId: unknown,
): Promise<NotificationUserRole | null> {
  const id = parsePositiveId(userId);
  const rows = await queryCommunicationDatabase<MysqlRow<{ UserType: string }>[]>(
    'SELECT UserType FROM user_info WHERE U_ID = ? LIMIT 1',
    [id],
  );
  const userType = rows[0]?.UserType;
  if (userType === undefined) {
    // A user without a profile role is still eligible for notifications targeted to All.
    return null;
  }
  if (!isNotificationUserRole(userType)) {
    throw new CommunicationRepositoryError();
  }
  return userType;
}

function isNotificationUserRole(value: string): value is NotificationUserRole {
  return value !== 'All' && notificationAudiences.some((audience) => audience === value);
}

function isNotificationAudience(value: string): value is NotificationAudience {
  return notificationAudiences.some((audience) => audience === value);
}

function mapNotificationAudienceList(value: string | null): NotificationAudience[] {
  const audienceValues = value ? [...new Set(value.split(',').filter(Boolean))] : [];
  const supportedAudiences = audienceValues.filter(isNotificationAudience);
  if (supportedAudiences.length === 0 || supportedAudiences.length !== audienceValues.length) {
    throw new CommunicationRepositoryError();
  }
  return supportedAudiences;
}

export async function findNotificationsForAudience(
  userType: NotificationUserRole | null,
  cursor: number,
  limit: number,
): Promise<NotificationResponse[]> {
  if (!Number.isSafeInteger(cursor) || cursor < 0 || !Number.isSafeInteger(limit) || limit < 1) {
    throw new CommunicationRepositoryError();
  }

  // Administrators follow the same exact-role-or-All policy; no role gets implicit elevation.
  const rows = await queryCommunicationDatabase<MysqlRow<NotificationListRow>[]>(
    "SELECT n.NF_ID, n.CreatedBy, n.CreatedAt, n.Message, n.Event, n.AN_ID, n.DI_ID, n.IN_ID, GROUP_CONCAT(DISTINCT audience.UserType ORDER BY audience.UserType SEPARATOR ',') AS AudienceTypes FROM notifications n INNER JOIN notification_user_types audience ON audience.NF_ID = n.NF_ID WHERE (audience.UserType = 'All' OR (? IS NOT NULL AND audience.UserType = ?)) AND n.NF_ID > ? GROUP BY n.NF_ID, n.CreatedBy, n.CreatedAt, n.Message, n.Event, n.AN_ID, n.DI_ID, n.IN_ID ORDER BY n.CreatedAt ASC, n.NF_ID ASC LIMIT ?",
    [userType, userType, cursor, limit],
  );
  return rows.map((row) => mapNotificationRow(row, mapNotificationAudienceList(row.AudienceTypes)));
}

export async function findNotificationRecipientIds(
  audiences: NotificationAudience[],
): Promise<number[]> {
  if (audiences.length === 0) {
    throw new CommunicationRepositoryError();
  }

  const supportedAudiences = audiences.every(isNotificationAudience);
  if (!supportedAudiences) {
    throw new CommunicationRepositoryError();
  }

  // All includes every existing user. Role audiences use exact user_info role matches only.
  if (audiences.includes('All')) {
    const rows = await queryCommunicationDatabase<MysqlRow<{ U_ID: DatabaseId }>[]>(
      'SELECT U_ID FROM users',
    );
    return [...new Set(rows.map((row) => mapDatabaseId(row.U_ID)))];
  }

  const rows = await queryCommunicationDatabase<MysqlRow<{ U_ID: DatabaseId }>[]>(
    `SELECT DISTINCT u.U_ID FROM users u INNER JOIN user_info ui ON ui.U_ID = u.U_ID WHERE ui.UserType IN (${audiences
      .map(() => '?')
      .join(', ')})`,
    audiences,
  );
  return [...new Set(rows.map((row) => mapDatabaseId(row.U_ID)))];
}

async function referenceExists(sql: string, value: unknown): Promise<boolean> {
  const id = parsePositiveId(value);
  const rows = await queryCommunicationDatabase<mysql.RowDataPacket[]>(sql, [id]);
  return rows.length > 0;
}

// Select only primary-key columns; reference checks must not load user or incident details.
export function userExists(userId: unknown): Promise<boolean> {
  return referenceExists('SELECT U_ID FROM users WHERE U_ID = ? LIMIT 1', userId);
}

export function disasterExists(disasterId: unknown): Promise<boolean> {
  return referenceExists('SELECT DI_ID FROM disasters WHERE DI_ID = ? LIMIT 1', disasterId);
}

export async function userCanAccessDisasterChat(
  userId: unknown,
  role: UserRole,
  disasterId: unknown,
): Promise<boolean> {
  const id = parsePositiveId(disasterId);
  const actorId = parsePositiveId(userId);
  if (role === 'Administrator') {
    return true;
  }

  // Match existing civilian report ownership, officer authority, and responder assignment rules.
  const accessSqlByRole: Partial<Record<UserRole, string>> = {
    Civilian: `SELECT i.IN_ID
      FROM disaster_incidents di
      INNER JOIN incidents i ON i.IN_ID = di.IN_ID
      WHERE di.DI_ID = ? AND i.RecordedBy = ? AND i.IsDeleted = 0
      LIMIT 1`,
    Government_Officer: `SELECT i.IN_ID
      FROM disaster_incidents di
      INNER JOIN incidents i ON i.IN_ID = di.IN_ID
      INNER JOIN incident_allocation assigned ON assigned.IN_ID = i.IN_ID
      INNER JOIN user_info assigned_user ON assigned_user.U_ID = assigned.U_ID
      INNER JOIN user_info actor ON actor.U_ID = ? AND actor.UserType = 'Government_Officer'
      WHERE di.DI_ID = ? AND i.IsDeleted = 0
        AND actor.AuthorityTypeID IS NOT NULL
        AND assigned_user.AuthorityTypeID = actor.AuthorityTypeID
      LIMIT 1`,
    Emergency_Team: `SELECT i.IN_ID
      FROM disaster_incidents di
      INNER JOIN incidents i ON i.IN_ID = di.IN_ID
      INNER JOIN incident_allocation assigned ON assigned.IN_ID = i.IN_ID
      INNER JOIN team_allocation team ON team.AL_ID = assigned.AL_ID
      WHERE di.DI_ID = ? AND i.IsDeleted = 0 AND team.AllocatedTo = ?
      LIMIT 1`,
  };
  const sql = accessSqlByRole[role];
  if (!sql) {
    return false;
  }
  const values = role === 'Government_Officer'
    ? [actorId, id]
    : [id, actorId];
  const rows = await queryCommunicationDatabase<mysql.RowDataPacket[]>(sql, values);
  return rows.length > 0;
}

export function incidentExists(incidentId: unknown): Promise<boolean> {
  return referenceExists('SELECT IN_ID FROM incidents WHERE IN_ID = ? LIMIT 1', incidentId);
}

export function announcementExists(announcementId: unknown): Promise<boolean> {
  return referenceExists('SELECT AN_ID FROM announcement WHERE AN_ID = ? LIMIT 1', announcementId);
}

export async function findAnnouncementReadEligibility(
  announcementId: unknown,
): Promise<AnnouncementReadEligibilityRow | undefined> {
  const id = parsePositiveId(announcementId);
  const rows = await queryCommunicationDatabase<MysqlRow<AnnouncementReadEligibilityRow>[]>(
    'SELECT AN_ID, IsActive, (ExpiresAt IS NULL OR ExpiresAt > CURRENT_TIMESTAMP) AS IsUnexpired FROM announcement WHERE AN_ID = ? LIMIT 1',
    [id],
  );
  return rows[0];
}

export async function findAnnouncementRead(
  announcementId: unknown,
  userId: unknown,
): Promise<AnnouncementReadResponse | undefined> {
  const anId = parsePositiveId(announcementId);
  const readerId = parsePositiveId(userId);
  const rows = await queryCommunicationDatabase<MysqlRow<AnnouncementReadRow>[]>(
    'SELECT AN_ID, U_ID, ReadAt FROM announcement_reads WHERE AN_ID = ? AND U_ID = ? LIMIT 1',
    [anId, readerId],
  );
  return rows[0] ? mapAnnouncementReadRow(rows[0]) : undefined;
}

export async function insertAnnouncementReadIfEligible(
  announcementId: unknown,
  userId: unknown,
): Promise<void> {
  const anId = parsePositiveId(announcementId);
  const readerId = parsePositiveId(userId);

  try {
    // Let the DB set ReadAt and only insert while the announcement is active and unexpired.
    await executeDatabaseQuery<mysql.ResultSetHeader>(
      'INSERT INTO announcement_reads (AN_ID, U_ID) SELECT AN_ID, ? FROM announcement WHERE AN_ID = ? AND IsActive = 1 AND (ExpiresAt IS NULL OR ExpiresAt > CURRENT_TIMESTAMP)',
      [readerId, anId],
    );
  } catch (error) {
    // The composite primary key makes a concurrent duplicate read an expected no-op.
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ER_DUP_ENTRY'
    ) {
      return;
    }
    throw new CommunicationRepositoryError();
  }
}

export async function countUnreadAnnouncements(userId: unknown): Promise<number> {
  const readerId = parsePositiveId(userId);
  const rows = await queryCommunicationDatabase<
    MysqlRow<{ UnreadCount: number | string }>[]
  >(
    'SELECT COUNT(*) AS UnreadCount FROM announcement a WHERE a.IsActive = 1 AND (a.ExpiresAt IS NULL OR a.ExpiresAt > CURRENT_TIMESTAMP) AND NOT EXISTS (SELECT 1 FROM announcement_reads ar WHERE ar.AN_ID = a.AN_ID AND ar.U_ID = ?)',
    [readerId],
  );
  const unreadCount = Number(rows[0]?.UnreadCount);
  if (!Number.isSafeInteger(unreadCount) || unreadCount < 0) {
    throw new CommunicationRepositoryError();
  }
  return unreadCount;
}

async function findDeviceRowByToken(deviceToken: string): Promise<MysqlRow<DeviceRow> | undefined> {
  const rows = await queryCommunicationDatabase<MysqlRow<DeviceRow>[]>(
    'SELECT UD_ID, U_ID, DeviceToken, Platform, IsActive, CreatedAt, LastSeenAt FROM user_devices WHERE DeviceToken = ? LIMIT 1',
    [deviceToken],
  );
  return rows[0];
}

async function findDeviceRowById(
  deviceId: number,
  userId: number,
): Promise<MysqlRow<DeviceRow> | undefined> {
  const rows = await queryCommunicationDatabase<MysqlRow<DeviceRow>[]>(
    'SELECT UD_ID, U_ID, DeviceToken, Platform, IsActive, CreatedAt, LastSeenAt FROM user_devices WHERE UD_ID = ? AND U_ID = ? LIMIT 1',
    [deviceId, userId],
  );
  return rows[0];
}

async function refreshOwnedDevice(
  device: MysqlRow<DeviceRow>,
  userId: number,
): Promise<DeviceResponse> {
  // Reactivation changes only activity time/status; token ownership and platform stay put.
  await queryCommunicationDatabase<mysql.ResultSetHeader>(
    'UPDATE user_devices SET IsActive = 1, LastSeenAt = CURRENT_TIMESTAMP WHERE UD_ID = ? AND U_ID = ?',
    [device.UD_ID, userId],
  );
  const refreshedDevice = await findDeviceRowById(mapDatabaseId(device.UD_ID), userId);
  if (!refreshedDevice) {
    throw new CommunicationRepositoryError();
  }
  return mapDeviceRow(refreshedDevice);
}

function isDuplicateDeviceTokenError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'ER_DUP_ENTRY'
  );
}

export async function registerUserDevice(
  userId: unknown,
  deviceToken: string,
  platform: DevicePlatform,
): Promise<DeviceResponse> {
  const ownerId = parsePositiveId(userId);
  const existingDevice = await findDeviceRowByToken(deviceToken);
  if (existingDevice) {
    if (mapDatabaseId(existingDevice.U_ID) !== ownerId) {
      throw new DeviceTokenAlreadyRegisteredError();
    }
    return refreshOwnedDevice(existingDevice, ownerId);
  }

  let insertResult: mysql.ResultSetHeader;
  try {
    // LastSeenAt has no DB default, so set both timestamps explicitly on first registration.
    insertResult = await executeDatabaseQuery<mysql.ResultSetHeader>(
      'INSERT INTO user_devices (U_ID, DeviceToken, Platform, IsActive, CreatedAt, LastSeenAt) VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
      [ownerId, deviceToken, platform],
    );
  } catch (error) {
    if (!isDuplicateDeviceTokenError(error)) {
      throw new CommunicationRepositoryError();
    }

    // Another request may have claimed the globally unique token after our first lookup.
    const concurrentDevice = await findDeviceRowByToken(deviceToken);
    if (!concurrentDevice) {
      throw new CommunicationRepositoryError();
    }
    if (mapDatabaseId(concurrentDevice.U_ID) !== ownerId) {
      throw new DeviceTokenAlreadyRegisteredError();
    }
    return refreshOwnedDevice(concurrentDevice, ownerId);
  }

  const deviceId = mapDatabaseId(insertResult.insertId);
  if (deviceId < 1) {
    throw new CommunicationRepositoryError();
  }
  const insertedDevice = await findDeviceRowById(deviceId, ownerId);
  if (!insertedDevice) {
    throw new CommunicationRepositoryError();
  }
  return mapDeviceRow(insertedDevice);
}

export async function deactivateUserDevice(userId: unknown, deviceId: unknown): Promise<void> {
  const ownerId = parsePositiveId(userId);
  const id = parsePositiveId(deviceId);
  const result = await queryCommunicationDatabase<mysql.ResultSetHeader>(
    'UPDATE user_devices SET IsActive = 0, LastSeenAt = CURRENT_TIMESTAMP WHERE UD_ID = ? AND U_ID = ?',
    [id, ownerId],
  );
  if (result.affectedRows > 0) {
    return;
  }

  // Distinguish an already inactive device from a missing or differently owned device.
  const device = await findDeviceRowById(id, ownerId);
  if (!device) {
    throw new DeviceNotFoundError();
  }
}

export function notificationExists(notificationId: unknown): Promise<boolean> {
  return referenceExists('SELECT NF_ID FROM notifications WHERE NF_ID = ? LIMIT 1', notificationId);
}

export function chatRoomExists(chatRoomId: unknown): Promise<boolean> {
  return referenceExists(
    'SELECT DCI_ID FROM disaster_chat_info WHERE DCI_ID = ? LIMIT 1',
    chatRoomId,
  );
}

export async function findChatRoomByDisasterId(
  disasterId: unknown,
): Promise<ChatRoomResponse | null> {
  const id = parsePositiveId(disasterId);
  const rows = await queryCommunicationDatabase<MysqlRow<ChatRoomRow>[]>(
    'SELECT DCI_ID, DI_ID, StartedAt, EndedAt FROM disaster_chat_info WHERE DI_ID = ? LIMIT 1',
    [id],
  );
  return rows[0] ? mapChatRoomRow(rows[0]) : null;
}

export async function findChatRoomById(chatRoomId: unknown): Promise<ChatRoomResponse | null> {
  const id = parsePositiveId(chatRoomId);
  const rows = await queryCommunicationDatabase<MysqlRow<ChatRoomRow>[]>(
    'SELECT DCI_ID, DI_ID, StartedAt, EndedAt FROM disaster_chat_info WHERE DCI_ID = ? LIMIT 1',
    [id],
  );
  return rows[0] ? mapChatRoomRow(rows[0]) : null;
}

// Create the room only when a caller is about to send the first message; reads stay side-effect free.
export async function getOrCreateChatRoomForFirstMessage(
  disasterId: unknown,
): Promise<ChatRoomResponse> {
  const id = parsePositiveId(disasterId);
  if (!(await disasterExists(id))) {
    throw new CommunicationReferenceNotFoundError();
  }

  const existingRoom = await findChatRoomByDisasterId(id);
  if (existingRoom) {
    return existingRoom;
  }

  try {
    await queryCommunicationDatabase<mysql.ResultSetHeader>(
      'INSERT INTO disaster_chat_info (DI_ID, StartedAt, EndedAt) VALUES (?, CURRENT_TIMESTAMP, NULL)',
      [id],
    );
  } catch (insertError) {
    // DI_ID is unique; if another request created the room first, reuse that row.
    const roomCreatedByConcurrentRequest = await findChatRoomByDisasterId(id);
    if (roomCreatedByConcurrentRequest) {
      return roomCreatedByConcurrentRequest;
    }
    throw insertError;
  }

  const createdRoom = await findChatRoomByDisasterId(id);
  if (!createdRoom) {
    throw new CommunicationRepositoryError();
  }
  return createdRoom;
}

export async function closeChatRoom(chatRoomId: unknown): Promise<ChatRoomResponse> {
  const id = parsePositiveId(chatRoomId);
  const existingRoom = await findChatRoomById(id);
  if (!existingRoom) {
    throw new CommunicationReferenceNotFoundError();
  }
  // A repeated close must preserve the original end time.
  if (existingRoom.endedAt !== null) {
    return existingRoom;
  }

  await queryCommunicationDatabase<mysql.ResultSetHeader>(
    'UPDATE disaster_chat_info SET EndedAt = CURRENT_TIMESTAMP WHERE DCI_ID = ? AND EndedAt IS NULL',
    [id],
  );

  const closedRoom = await findChatRoomById(id);
  if (!closedRoom) {
    throw new CommunicationRepositoryError();
  }
  if (closedRoom.endedAt === null) {
    throw new CommunicationRepositoryError();
  }
  return closedRoom;
}

export async function insertChatMessage(
  chatRoomId: unknown,
  senderId: unknown,
  message: string,
): Promise<ChatMessageResponse> {
  const roomId = parsePositiveId(chatRoomId);
  const userId = parsePositiveId(senderId);
  // Let MySQL generate DC_ID and SentAt, then return the persisted timestamp and row ID.
  const insertResult = await queryCommunicationDatabase<mysql.ResultSetHeader>(
    'INSERT INTO disaster_chat (DCI_ID, SentBy, Message) VALUES (?, ?, ?)',
    [roomId, userId, message],
  );
  const messageId = mapDatabaseId(insertResult.insertId);
  if (messageId < 1) {
    throw new CommunicationRepositoryError();
  }

  const rows = await queryCommunicationDatabase<MysqlRow<ChatMessageRow>[]>(
    'SELECT DC_ID, DCI_ID, SentBy, SentAt, Message FROM disaster_chat WHERE DC_ID = ? LIMIT 1',
    [messageId],
  );
  if (!rows[0]) {
    throw new CommunicationRepositoryError();
  }
  return mapChatMessageRow(rows[0]);
}

export async function findChatMessagesAfterCursor(
  chatRoomId: unknown,
  cursor: number,
  limit: number,
): Promise<ChatMessageResponse[]> {
  const roomId = parsePositiveId(chatRoomId);
  if (!Number.isSafeInteger(cursor) || cursor < 0 || !Number.isSafeInteger(limit) || limit < 1) {
    throw new CommunicationRepositoryError();
  }

  // cursor is the last seen DC_ID; SentAt plus DC_ID gives deterministic chronological order.
  const rows = await queryCommunicationDatabase<MysqlRow<ChatMessageRow>[]>(
    'SELECT DC_ID, DCI_ID, SentBy, SentAt, Message FROM disaster_chat WHERE DCI_ID = ? AND DC_ID > ? ORDER BY SentAt ASC, DC_ID ASC LIMIT ?',
    [roomId, cursor, limit],
  );
  return rows.map(mapChatMessageRow);
}

export async function insertAnnouncement(
  creatorId: unknown,
  title: string | null,
  message: string,
  expiresAt: Date | null,
): Promise<AnnouncementResponse> {
  const userId = parsePositiveId(creatorId);
  // CreatedAt and AN_ID are generated by the shared database defaults/auto-increment.
  const insertResult = await queryCommunicationDatabase<mysql.ResultSetHeader>(
    'INSERT INTO announcement (CreatedBy, Title, Message, IsActive, ExpiresAt) VALUES (?, ?, ?, 1, ?)',
    [userId, title, message, expiresAt],
  );
  const announcementId = mapDatabaseId(insertResult.insertId);
  if (announcementId < 1) {
    throw new CommunicationRepositoryError();
  }

  const rows = await queryCommunicationDatabase<MysqlRow<AnnouncementRow>[]>(
    'SELECT AN_ID, CreatedBy, CreatedAt, Title, Message, IsActive, ExpiresAt FROM announcement WHERE AN_ID = ? LIMIT 1',
    [announcementId],
  );
  if (!rows[0]) {
    throw new CommunicationRepositoryError();
  }
  return mapAnnouncementRow(rows[0]);
}

export async function findActiveAnnouncementsAfterCursor(
  cursor: number,
  limit: number,
): Promise<AnnouncementResponse[]> {
  if (!Number.isSafeInteger(cursor) || cursor < 0 || !Number.isSafeInteger(limit) || limit < 1) {
    throw new CommunicationRepositoryError();
  }

  // Use database time for expiry checks so all clients share one consistent cutoff.
  const rows = await queryCommunicationDatabase<MysqlRow<AnnouncementRow>[]>(
    'SELECT AN_ID, CreatedBy, CreatedAt, Title, Message, IsActive, ExpiresAt FROM announcement WHERE IsActive = 1 AND (ExpiresAt IS NULL OR ExpiresAt > CURRENT_TIMESTAMP) AND AN_ID > ? ORDER BY AN_ID ASC LIMIT ?',
    [cursor, limit],
  );
  return rows.map(mapAnnouncementRow);
}

export async function setAnnouncementInactive(announcementId: unknown): Promise<boolean> {
  const id = parsePositiveId(announcementId);
  // Restrict the update to the active flag; repeated deactivation remains a no-op.
  const result = await queryCommunicationDatabase<mysql.ResultSetHeader>(
    'UPDATE announcement SET IsActive = 0 WHERE AN_ID = ? AND IsActive = 1',
    [id],
  );
  return result.affectedRows > 0;
}
