import {
  notificationAudiences,
  notificationEvents,
  type CreateAnnouncementRequest,
  type CreateNotificationRequest,
  type DevicePlatform,
  type NotificationAudience,
  type NotificationEvent,
  devicePlatforms,
  type RegisterDeviceRequest,
} from './communication.types';

export class InvalidReferenceIdError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_REFERENCE_ID';

  constructor() {
    super('Reference ID must be a positive safe integer.');
    this.name = 'InvalidReferenceIdError';
  }
}

export class CommunicationReferenceNotFoundError extends Error {
  readonly statusCode = 404;
  readonly code = 'COMMUNICATION_REFERENCE_NOT_FOUND';

  constructor() {
    super('Referenced communication resource was not found.');
    this.name = 'CommunicationReferenceNotFoundError';
  }
}

export class InvalidAnnouncementError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_ANNOUNCEMENT';

  constructor(message = 'Announcement data is invalid.') {
    super(message);
    this.name = 'InvalidAnnouncementError';
  }
}

export class AnnouncementNotFoundError extends Error {
  readonly statusCode = 404;
  readonly code = 'ANNOUNCEMENT_NOT_FOUND';

  constructor() {
    super('Announcement was not found.');
    this.name = 'AnnouncementNotFoundError';
  }
}

export class AnnouncementUnavailableError extends Error {
  readonly statusCode = 409;
  readonly code = 'ANNOUNCEMENT_UNAVAILABLE';

  constructor() {
    super('Announcement is inactive or expired.');
    this.name = 'AnnouncementUnavailableError';
  }
}

export class InvalidNotificationError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_NOTIFICATION';

  constructor(message = 'Notification data is invalid.') {
    super(message);
    this.name = 'InvalidNotificationError';
  }
}

export class InvalidNotificationQueryError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_NOTIFICATION_QUERY';

  constructor(message = 'Notification query is invalid.') {
    super(message);
    this.name = 'InvalidNotificationQueryError';
  }
}

export class InvalidDeviceError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_DEVICE';

  constructor(message = 'Device registration data is invalid.') {
    super(message);
    this.name = 'InvalidDeviceError';
  }
}

export class DeviceTokenAlreadyRegisteredError extends Error {
  readonly statusCode = 409;
  readonly code = 'DEVICE_TOKEN_ALREADY_REGISTERED';

  constructor() {
    super('Device token is already registered to another user.');
    this.name = 'DeviceTokenAlreadyRegisteredError';
  }
}

export class DeviceNotFoundError extends Error {
  readonly statusCode = 404;
  readonly code = 'DEVICE_NOT_FOUND';

  constructor() {
    super('Device was not found for this user.');
    this.name = 'DeviceNotFoundError';
  }
}

// Count Unicode code points rather than JavaScript UTF-16 code units.
export const MAX_CHAT_MESSAGE_LENGTH = 2000;
export const DEFAULT_CHAT_HISTORY_LIMIT = 20;
export const MAX_CHAT_HISTORY_LIMIT = 100;
export const MAX_ANNOUNCEMENT_LIMIT = 100;
export const DEFAULT_ANNOUNCEMENT_LIMIT = 20;
export const MAX_NOTIFICATION_LIMIT = 100;
export const DEFAULT_NOTIFICATION_LIMIT = 20;

export class InvalidChatMessageError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_CHAT_MESSAGE';

  constructor() {
    super(`Message must contain 1 to ${MAX_CHAT_MESSAGE_LENGTH} characters.`);
    this.name = 'InvalidChatMessageError';
  }
}

export class InvalidChatHistoryQueryError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_CHAT_HISTORY_QUERY';

  constructor() {
    super(
      `History limit must be between 1 and ${MAX_CHAT_HISTORY_LIMIT}; cursor must be a positive safe integer.`,
    );
    this.name = 'InvalidChatHistoryQueryError';
  }
}

// Reject malformed or unsafe IDs before they can become database query parameters.
export function parsePositiveId(value: unknown): number {
  if (typeof value === 'number') {
    if (Number.isSafeInteger(value) && value > 0) {
      return value;
    }
    throw new InvalidReferenceIdError();
  }

  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidReferenceIdError();
  }

  const parsedValue = Number(value);
  if (!Number.isSafeInteger(parsedValue)) {
    throw new InvalidReferenceIdError();
  }

  return parsedValue;
}

export function normalizeChatMessage(value: unknown): string {
  if (typeof value !== 'string') {
    throw new InvalidChatMessageError();
  }

  const message = value.trim();
  const characterCount = Array.from(message).length;
  if (characterCount === 0 || characterCount > MAX_CHAT_MESSAGE_LENGTH) {
    throw new InvalidChatMessageError();
  }

  return message;
}

export interface ValidatedDeviceInput {
  deviceToken: string;
  platform: DevicePlatform;
}

function isDevicePlatform(value: unknown): value is DevicePlatform {
  return typeof value === 'string' && devicePlatforms.some((platform) => platform === value);
}

export function validateDeviceInput(value: unknown): ValidatedDeviceInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidDeviceError();
  }

  const request = value as Partial<RegisterDeviceRequest>;
  if (typeof request.deviceToken !== 'string') {
    throw new InvalidDeviceError('Device token is required.');
  }
  const deviceToken = request.deviceToken.trim();
  if (deviceToken.length === 0 || Array.from(deviceToken).length > 512) {
    throw new InvalidDeviceError('Device token must contain between 1 and 512 characters.');
  }
  if (!isDevicePlatform(request.platform)) {
    throw new InvalidDeviceError('Device platform is not supported.');
  }

  // Keep the token internal; callers must never receive it in errors or API responses.
  return { deviceToken, platform: request.platform };
}

export function parseChatHistoryLimit(value: unknown): number {
  if (value === undefined) {
    return DEFAULT_CHAT_HISTORY_LIMIT;
  }
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidChatHistoryQueryError();
  }

  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit > MAX_CHAT_HISTORY_LIMIT) {
    throw new InvalidChatHistoryQueryError();
  }

  return limit;
}

// Zero is the internal first-page sentinel; public cursors must be positive message IDs.
export function parseChatHistoryCursor(value: unknown): number {
  if (value === undefined) {
    return 0;
  }
  try {
    return parsePositiveId(value);
  } catch (error) {
    if (error instanceof InvalidReferenceIdError) {
      throw new InvalidChatHistoryQueryError();
    }
    throw error;
  }
}

export interface ValidatedAnnouncementInput {
  title: string | null;
  message: string;
  expiresAt: Date | null;
}

export interface ValidatedNotificationInput {
  message: string;
  event: NotificationEvent;
  audiences: NotificationAudience[];
  anId: number | null;
  diId: number | null;
  inId: number | null;
}

function isNotificationEvent(value: unknown): value is NotificationEvent {
  return typeof value === 'string' && notificationEvents.some((event) => event === value);
}

function isNotificationAudience(value: unknown): value is NotificationAudience {
  return typeof value === 'string' && notificationAudiences.some((audience) => audience === value);
}

function parseOptionalNotificationReference(value: unknown): number | null {
  return value === undefined || value === null ? null : parsePositiveId(value);
}

export function validateNotificationInput(value: unknown): ValidatedNotificationInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidNotificationError();
  }

  const request = value as Partial<CreateNotificationRequest>;
  if (typeof request.message !== 'string' || request.message.trim().length === 0) {
    throw new InvalidNotificationError('Notification message is required.');
  }
  if (!isNotificationEvent(request.event)) {
    throw new InvalidNotificationError('Notification event is not supported.');
  }
  if (!Array.isArray(request.audiences) || request.audiences.length === 0) {
    throw new InvalidNotificationError('At least one notification audience is required.');
  }
  if (!request.audiences.every(isNotificationAudience)) {
    throw new InvalidNotificationError('One or more notification audiences are not supported.');
  }
  if (new Set(request.audiences).size !== request.audiences.length) {
    throw new InvalidNotificationError('Notification audiences must not contain duplicates.');
  }

  // The caller chooses role audiences; the current schema has no chat-room/message reference.
  return {
    message: request.message.trim(),
    event: request.event,
    audiences: [...request.audiences],
    anId: parseOptionalNotificationReference(request.anId),
    diId: parseOptionalNotificationReference(request.diId),
    inId: parseOptionalNotificationReference(request.inId),
  };
}

export function parseNotificationLimit(value: unknown): number {
  if (value === undefined) {
    return DEFAULT_NOTIFICATION_LIMIT;
  }
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidNotificationQueryError('Notification limit must be a positive integer.');
  }
  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit > MAX_NOTIFICATION_LIMIT) {
    throw new InvalidNotificationQueryError(
      `Notification limit cannot exceed ${MAX_NOTIFICATION_LIMIT}.`,
    );
  }
  return limit;
}

// Zero is the internal first-page sentinel; public cursors are positive notification IDs.
export function parseNotificationCursor(value: unknown): number {
  if (value === undefined) {
    return 0;
  }
  try {
    return parsePositiveId(value);
  } catch (error) {
    if (error instanceof InvalidReferenceIdError) {
      throw new InvalidNotificationQueryError('Notification cursor must be a positive ID.');
    }
    throw error;
  }
}

// Titles are optional; blank titles become NULL to match the shared table's nullable column.
export function validateAnnouncementInput(value: unknown): ValidatedAnnouncementInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidAnnouncementError();
  }

  const request = value as Partial<CreateAnnouncementRequest>;
  let title: string | null = null;
  if (request.title !== undefined && request.title !== null) {
    if (typeof request.title !== 'string') {
      throw new InvalidAnnouncementError('Announcement title must be text.');
    }
    const trimmedTitle = request.title.trim();
    if (Array.from(trimmedTitle).length > 150) {
      throw new InvalidAnnouncementError('Announcement title cannot exceed 150 characters.');
    }
    title = trimmedTitle.length > 0 ? trimmedTitle : null;
  }

  if (typeof request.message !== 'string' || request.message.trim().length === 0) {
    throw new InvalidAnnouncementError('Announcement message is required.');
  }

  let expiresAt: Date | null = null;
  if (request.expiresAt !== undefined && request.expiresAt !== null) {
    if (
      typeof request.expiresAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(
        request.expiresAt,
      )
    ) {
      throw new InvalidAnnouncementError('Expiration must be an ISO 8601 timestamp with timezone.');
    }

    const parsedExpiry = new Date(request.expiresAt);
    if (!Number.isFinite(parsedExpiry.getTime()) || parsedExpiry.getTime() <= Date.now()) {
      throw new InvalidAnnouncementError('Expiration must be a future date and time.');
    }
    expiresAt = parsedExpiry;
  }

  // Persist trimmed message text to avoid storing accidental leading/trailing whitespace.
  return {
    title,
    message: request.message.trim(),
    expiresAt,
  };
}

export function parseAnnouncementLimit(value: unknown): number {
  if (value === undefined) {
    return DEFAULT_ANNOUNCEMENT_LIMIT;
  }
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidAnnouncementError('Announcement limit must be a positive integer.');
  }
  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit > MAX_ANNOUNCEMENT_LIMIT) {
    throw new InvalidAnnouncementError(`Announcement limit cannot exceed ${MAX_ANNOUNCEMENT_LIMIT}.`);
  }
  return limit;
}

export function parseAnnouncementCursor(value: unknown): number {
  if (value === undefined) {
    return 0;
  }
  try {
    return parsePositiveId(value);
  } catch (error) {
    if (error instanceof InvalidReferenceIdError) {
      throw new InvalidAnnouncementError('Announcement cursor must be a positive ID.');
    }
    throw error;
  }
}

// This checks that an ID exists; callers must authenticate or otherwise resolve its source first.
export async function requireExistingReference(
  value: unknown,
  exists: (id: number) => Promise<boolean>,
): Promise<number> {
  const id = parsePositiveId(value);
  if (!(await exists(id))) {
    throw new CommunicationReferenceNotFoundError();
  }
  return id;
}
