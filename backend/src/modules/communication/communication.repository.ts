import type { PoolConnection } from 'mysql2/promise';
import type { ExecuteValues } from 'mysql2';
import mysql from 'mysql2/promise';
import { executeDatabaseQuery, withDatabaseTransaction } from '../../config/db';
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
} from './communication.types';
import { parsePositiveId } from './communication.validation';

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

export interface DeviceRow {
  UD_ID: DatabaseId;
  U_ID: DatabaseId;
  DeviceToken: string;
  Platform: DevicePlatform;
  IsActive: number | boolean;
  CreatedAt: DatabaseDateTime;
  LastSeenAt: DatabaseDateTime;
}

export class CommunicationRepositoryError extends Error {
  readonly statusCode = 500;
  readonly code = 'COMMUNICATION_DATA_ACCESS_FAILED';

  constructor() {
    super('Communication data operation failed.');
    this.name = 'CommunicationRepositoryError';
  }
}

function mapDatabaseId(value: DatabaseId): number {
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

export function incidentExists(incidentId: unknown): Promise<boolean> {
  return referenceExists('SELECT IN_ID FROM incidents WHERE IN_ID = ? LIMIT 1', incidentId);
}

export function announcementExists(announcementId: unknown): Promise<boolean> {
  return referenceExists('SELECT AN_ID FROM announcement WHERE AN_ID = ? LIMIT 1', announcementId);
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
