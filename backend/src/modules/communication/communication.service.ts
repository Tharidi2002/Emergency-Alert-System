import type {
  AnnouncementResponse,
  AnnouncementReadResponse,
  ChatMessageResponse,
  ChatRoomResponse,
  PaginatedResponse,
  NotificationResponse,
  NotificationUserRole,
  DeviceResponse,
} from './communication.types';
import {
  findChatRoomByDisasterId,
  findChatRoomById,
  disasterExists,
  userCanAccessDisasterChat,
  findChatMessagesAfterCursor,
  getOrCreateChatRoomForFirstMessage,
  insertChatMessage,
  insertAnnouncement,
  findActiveAnnouncementsAfterCursor,
  setAnnouncementInactive,
  announcementExists,
  findAnnouncementRead,
  findAnnouncementReadEligibility,
  insertAnnouncementReadIfEligible,
  countUnreadAnnouncements as countUnreadAnnouncementsInRepository,
  insertNotificationWithAudiences,
  userExists,
  incidentExists,
  findNotificationUserRole,
  findNotificationsForAudience,
  registerUserDevice,
  deactivateUserDevice as deactivateUserDeviceInRepository,
} from './communication.repository';
import {
  AnnouncementUnavailableError,
  AnnouncementNotFoundError,
  CommunicationReferenceNotFoundError,
  normalizeChatMessage,
  parseAnnouncementCursor,
  parseAnnouncementLimit,
  parseChatHistoryCursor,
  parseChatHistoryLimit,
  parsePositiveId,
  requireExistingReference,
  validateAnnouncementInput,
  validateNotificationInput,
  parseNotificationCursor,
  parseNotificationLimit,
  validateDeviceInput,
} from './communication.validation';
import type { UserRole } from '../../middlewares/roleContext';

export interface ChatActor {
  userId: number;
  role: UserRole;
}

export class ChatRoomNotFoundError extends Error {
  readonly statusCode = 404;
  readonly code = 'CHAT_ROOM_NOT_FOUND';

  constructor() {
    super('Chat room was not found for this disaster.');
    this.name = 'ChatRoomNotFoundError';
  }
}

export class ChatRoomClosedError extends Error {
  readonly statusCode = 409;
  readonly code = 'CHAT_ROOM_CLOSED';

  constructor() {
    super('Chat room is closed.');
    this.name = 'ChatRoomClosedError';
  }
}

export class ChatAccessDeniedError extends Error {
  readonly statusCode = 403;
  readonly code = 'CHAT_ACCESS_DENIED';

  constructor() {
    super('You are not authorized to access this disaster chat.');
    this.name = 'ChatAccessDeniedError';
  }
}

async function requireDisasterChatAccess(
  disasterId: unknown,
  actor: ChatActor,
): Promise<number> {
  const id = parsePositiveId(disasterId);
  if (!(await disasterExists(id))) {
    throw new CommunicationReferenceNotFoundError();
  }
  if (!(await userCanAccessDisasterChat(actor.userId, actor.role, id))) {
    throw new ChatAccessDeniedError();
  }
  return id;
}

export async function createAnnouncement(
  creatorId: unknown,
  input: unknown,
): Promise<AnnouncementResponse> {
  const validatedInput = validateAnnouncementInput(input);
  // Use only the controller-supplied actor ID; never trust a creator ID from the request body.
  const userId = await requireExistingReference(creatorId, userExists);
  return insertAnnouncement(
    userId,
    validatedInput.title,
    validatedInput.message,
    validatedInput.expiresAt,
  );
}

export async function listActiveAnnouncements(
  query: { limit?: unknown; cursor?: unknown } = {},
): Promise<PaginatedResponse<AnnouncementResponse>> {
  const limit = parseAnnouncementLimit(query.limit);
  const cursor = parseAnnouncementCursor(query.cursor);
  // Fetch one extra row so the response can report hasMore without a separate COUNT query.
  const fetchedAnnouncements = await findActiveAnnouncementsAfterCursor(cursor, limit + 1);
  const hasMore = fetchedAnnouncements.length > limit;
  const items = hasMore ? fetchedAnnouncements.slice(0, limit) : fetchedAnnouncements;
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].anId : null;

  return { items, pagination: { nextCursor, hasMore } };
}

export async function deactivateAnnouncement(
  actorId: unknown,
  announcementId: unknown,
): Promise<void> {
  await requireExistingReference(actorId, userExists);
  const id = parsePositiveId(announcementId);
  const updated = await setAnnouncementInactive(id);
  // A zero-row update can mean already inactive or missing; distinguish those outcomes.
  if (!updated && !(await announcementExists(id))) {
    throw new AnnouncementNotFoundError();
  }
}

export async function markAnnouncementRead(
  readerId: unknown,
  announcementId: unknown,
): Promise<AnnouncementReadResponse> {
  const userId = await requireExistingReference(readerId, userExists);
  const anId = parsePositiveId(announcementId);

  // Return an existing receipt first so retries remain successful even after expiry.
  const existingRead = await findAnnouncementRead(anId, userId);
  if (existingRead) {
    return existingRead;
  }

  const eligibility = await findAnnouncementReadEligibility(anId);
  if (!eligibility) {
    throw new AnnouncementNotFoundError();
  }
  if (!eligibility.IsActive || !eligibility.IsUnexpired) {
    throw new AnnouncementUnavailableError();
  }

  // The insert rechecks eligibility in SQL to avoid racing an expiry or deactivation.
  await insertAnnouncementReadIfEligible(anId, userId);
  const insertedRead = await findAnnouncementRead(anId, userId);
  if (insertedRead) {
    return insertedRead;
  }

  // Eligibility may change between the read check and the guarded insert.
  const currentEligibility = await findAnnouncementReadEligibility(anId);
  if (!currentEligibility) {
    throw new AnnouncementNotFoundError();
  }
  throw new AnnouncementUnavailableError();
}

export async function countUnreadAnnouncements(readerId: unknown): Promise<number> {
  const userId = await requireExistingReference(readerId, userExists);
  return countUnreadAnnouncementsInRepository(userId);
}

export async function createNotification(
  creatorId: unknown,
  input: unknown,
): Promise<NotificationResponse> {
  const validatedInput = validateNotificationInput(input);
  const createdBy = await requireExistingReference(creatorId, userExists);

  // Optional foreign keys are checked before opening the write transaction.
  const [anId, diId, inId] = await Promise.all([
    validatedInput.anId === null
      ? null
      : requireExistingReference(validatedInput.anId, announcementExists),
    validatedInput.diId === null ? null : requireExistingReference(validatedInput.diId, disasterExists),
    validatedInput.inId === null ? null : requireExistingReference(validatedInput.inId, incidentExists),
  ]);

  return insertNotificationWithAudiences({
    createdBy,
    ...validatedInput,
    anId,
    diId,
    inId,
  });
}

export async function listNotificationsForUser(
  userId: unknown,
  query: { limit?: unknown; cursor?: unknown } = {},
): Promise<PaginatedResponse<NotificationResponse>> {
  const limit = parseNotificationLimit(query.limit);
  const cursor = parseNotificationCursor(query.cursor);
  const verifiedUserId = await requireExistingReference(userId, userExists);
  const userType: NotificationUserRole | null = await findNotificationUserRole(verifiedUserId);

  // Fetch one extra row so callers get hasMore without a separate COUNT query.
  const fetchedNotifications = await findNotificationsForAudience(userType, cursor, limit + 1);
  const hasMore = fetchedNotifications.length > limit;
  const items = hasMore ? fetchedNotifications.slice(0, limit) : fetchedNotifications;
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].nfId : null;

  return { items, pagination: { nextCursor, hasMore } };
}

export async function registerDevice(userId: unknown, input: unknown): Promise<DeviceResponse> {
  const validatedInput = validateDeviceInput(input);
  const ownerId = await requireExistingReference(userId, userExists);
  return registerUserDevice(ownerId, validatedInput.deviceToken, validatedInput.platform);
}

export async function deactivateDevice(userId: unknown, deviceId: unknown): Promise<void> {
  const ownerId = await requireExistingReference(userId, userExists);
  const id = parsePositiveId(deviceId);
  await deactivateUserDeviceInRepository(ownerId, id);
}

export async function sendDisasterChatMessage(
  disasterId: unknown,
  actor: ChatActor,
  messageInput: unknown,
): Promise<ChatMessageResponse> {
  // Validate content and sender before lazy room creation so rejected requests leave no empty room.
  const normalizedMessage = normalizeChatMessage(messageInput);
  const userId = await requireExistingReference(actor.userId, userExists);
  const id = await requireDisasterChatAccess(disasterId, actor);
  const room = await getOrCreateChatRoomForFirstMessage(id);

  if (room.endedAt !== null) {
    throw new ChatRoomClosedError();
  }

  return insertChatMessage(room.dciId, userId, normalizedMessage);
}

export async function readDisasterChatHistory(
  disasterId: unknown,
  actor: ChatActor,
  query: { limit?: unknown; cursor?: unknown } = {},
): Promise<PaginatedResponse<ChatMessageResponse>> {
  const limit = parseChatHistoryLimit(query.limit);
  const cursor = parseChatHistoryCursor(query.cursor);
  await requireExistingReference(actor.userId, userExists);
  const room = await readDisasterChatRoom(disasterId, actor);
  // Fetch one extra row to determine hasMore without a separate count query.
  const fetchedMessages = await findChatMessagesAfterCursor(room.dciId, cursor, limit + 1);
  const hasMore = fetchedMessages.length > limit;
  const items = hasMore ? fetchedMessages.slice(0, limit) : fetchedMessages;
  // Only expose a continuation cursor when another page is available.
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].dcId : null;

  return {
    items,
    pagination: { nextCursor, hasMore },
  };
}

// GET is read-only: an absent room is created later by the first-message flow.
export async function readDisasterChatRoom(
  disasterId: unknown,
  actor: ChatActor,
): Promise<ChatRoomResponse> {
  const id = await requireDisasterChatAccess(disasterId, actor);
  const room = await findChatRoomByDisasterId(id);
  if (!room) {
    throw new ChatRoomNotFoundError();
  }

  return room;
}

export async function requireOpenChatRoom(chatRoomId: unknown): Promise<ChatRoomResponse> {
  const id = parsePositiveId(chatRoomId);
  const room = await findChatRoomById(id);
  if (!room) {
    throw new CommunicationReferenceNotFoundError();
  }
  if (room.endedAt !== null) {
    throw new ChatRoomClosedError();
  }
  return room;
}
