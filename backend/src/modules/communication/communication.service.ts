import type {
  ChatMessageResponse,
  ChatRoomResponse,
  PaginatedResponse,
} from './communication.types';
import {
  findChatRoomByDisasterId,
  findChatRoomById,
  disasterExists,
  findChatMessagesAfterCursor,
  getOrCreateChatRoomForFirstMessage,
  insertChatMessage,
  userExists,
} from './communication.repository';
import {
  CommunicationReferenceNotFoundError,
  normalizeChatMessage,
  parseChatHistoryCursor,
  parseChatHistoryLimit,
  parsePositiveId,
  requireExistingReference,
} from './communication.validation';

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

export async function sendDisasterChatMessage(
  disasterId: unknown,
  senderId: unknown,
  messageInput: unknown,
): Promise<ChatMessageResponse> {
  // Validate content and sender before lazy room creation so rejected requests leave no empty room.
  const normalizedMessage = normalizeChatMessage(messageInput);
  const id = parsePositiveId(disasterId);
  const userId = await requireExistingReference(senderId, userExists);
  const room = await getOrCreateChatRoomForFirstMessage(id);

  if (room.endedAt !== null) {
    throw new ChatRoomClosedError();
  }

  return insertChatMessage(room.dciId, userId, normalizedMessage);
}

export async function readDisasterChatHistory(
  disasterId: unknown,
  readerId: unknown,
  query: { limit?: unknown; cursor?: unknown } = {},
): Promise<PaginatedResponse<ChatMessageResponse>> {
  const limit = parseChatHistoryLimit(query.limit);
  const cursor = parseChatHistoryCursor(query.cursor);
  await requireExistingReference(readerId, userExists);
  const room = await readDisasterChatRoom(disasterId);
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
export async function readDisasterChatRoom(disasterId: unknown): Promise<ChatRoomResponse> {
  const id = parsePositiveId(disasterId);
  if (!(await disasterExists(id))) {
    throw new CommunicationReferenceNotFoundError();
  }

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
