import type { ChatRoomResponse } from './communication.types';
import {
  findChatRoomByDisasterId,
  findChatRoomById,
  disasterExists,
} from './communication.repository';
import { CommunicationReferenceNotFoundError, parsePositiveId } from './communication.validation';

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
