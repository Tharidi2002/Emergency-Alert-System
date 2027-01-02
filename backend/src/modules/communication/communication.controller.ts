import type { Request, Response } from 'express';
import {
  type ChatActor,
  ChatAccessDeniedError,
  createAnnouncement,
  deactivateAnnouncement,
  listActiveAnnouncements,
  markAnnouncementRead,
  countUnreadAnnouncements,
  createNotification,
  listNotificationsForUser,
  registerDevice,
  deactivateDevice,
  readDisasterChatHistory,
  readDisasterChatRoom,
  sendDisasterChatMessage,
} from './communication.service';
import {
  publishAnnouncement,
  publishAnnouncementDeactivated,
  publishChatMessage,
  publishNotification,
} from './communication.socket';

class MissingCommunicationIdentityError extends Error {
  readonly statusCode = 401;
  readonly code = 'AUTHENTICATION_REQUIRED';

  constructor() {
    super('Authentication is required.');
    this.name = 'MissingCommunicationIdentityError';
  }
}

// Identity comes only from upstream authentication middleware; no client header is trusted.
function getAuthenticatedUserId(request: Request): number {
  const userId = request.auth?.userId;
  if (typeof userId !== 'number' || !Number.isSafeInteger(userId) || userId < 1) {
    throw new MissingCommunicationIdentityError();
  }
  return userId;
}

function getChatActor(request: Request): ChatActor {
  const userId = getAuthenticatedUserId(request);
  const role = request.auth?.role;
  if (
    role !== 'Administrator' &&
    role !== 'Civilian' &&
    role !== 'Government_Officer' &&
    role !== 'Emergency_Team'
  ) {
    throw new ChatAccessDeniedError();
  }
  return { userId, role };
}

export async function getDisasterChatRoom(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const room = await readDisasterChatRoom(request.params.diId, getChatActor(request));
    response.status(200).json(room);
  } catch (error) {
    next(error);
  }
}

export async function postDisasterChatMessage(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const actor = getChatActor(request);
    const message = await sendDisasterChatMessage(
      request.params.diId,
      actor,
      request.body?.message,
    );
    try {
      publishChatMessage(request.params.diId, message);
    } catch {
      response.setHeader('X-M08-Realtime-Status', 'publish-failed');
      console.error(`M08 chat realtime publish failed after message ${message.dcId} was saved.`);
    }
    response.status(201).json(message);
  } catch (error) {
    next(error);
  }
}

export async function getDisasterChatHistory(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const actor = getChatActor(request);
    const history = await readDisasterChatHistory(request.params.diId, actor, {
      limit: request.query.limit,
      cursor: request.query.cursor,
    });
    response.status(200).json(history);
  } catch (error) {
    next(error);
  }
}

// Announcements are global until a supported audience target exists in the shared schema.
export async function postAnnouncement(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const creatorId = getAuthenticatedUserId(request);
    const announcement = await createAnnouncement(creatorId, request.body);
    // Emit only after the insert has committed and the HTTP service returned the DTO.
    try {
      publishAnnouncement(announcement);
    } catch {
      response.setHeader('X-M08-Realtime-Status', 'publish-failed');
      console.error(`M08 announcement realtime publish failed after announcement ${announcement.anId} was saved.`);
    }
    response.status(201).json(announcement);
  } catch (error) {
    next(error);
  }
}

export async function getActiveAnnouncements(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const announcements = await listActiveAnnouncements({
      limit: request.query.limit,
      cursor: request.query.cursor,
    });
    response.status(200).json(announcements);
  } catch (error) {
    next(error);
  }
}

export async function patchDeactivateAnnouncement(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const actorId = getAuthenticatedUserId(request);
    await deactivateAnnouncement(actorId, request.params.anId);
    try {
      publishAnnouncementDeactivated(request.params.anId);
    } catch {
      response.setHeader('X-M08-Realtime-Status', 'publish-failed');
      console.error(`M08 announcement deactivation publish failed for announcement ${request.params.anId}.`);
    }
    response.status(204).end();
  } catch (error) {
    next(error);
  }
}

export async function postAnnouncementRead(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const readerId = getAuthenticatedUserId(request);
    const receipt = await markAnnouncementRead(readerId, request.params.anId);
    response.status(200).json(receipt);
  } catch (error) {
    next(error);
  }
}

export async function getAnnouncementUnreadCount(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const readerId = getAuthenticatedUserId(request);
    const unreadCount = await countUnreadAnnouncements(readerId);
    response.status(200).json({ unreadCount });
  } catch (error) {
    next(error);
  }
}

export async function postNotification(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const creatorId = getAuthenticatedUserId(request);
    const notification = await createNotification(creatorId, request.body);
    // Await audience lookup before responding so delivery is based on committed data.
    try {
      await publishNotification(notification);
    } catch {
      response.setHeader('X-M08-Realtime-Status', 'publish-failed');
      console.error(`M08 notification realtime publish failed after notification ${notification.nfId} was saved.`);
    }
    response.status(201).json(notification);
  } catch (error) {
    next(error);
  }
}

export async function getNotificationsForCurrentUser(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(request);
    const notifications = await listNotificationsForUser(userId, {
      limit: request.query.limit,
      cursor: request.query.cursor,
    });
    response.status(200).json(notifications);
  } catch (error) {
    next(error);
  }
}

export async function postDevice(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(request);
    const device = await registerDevice(userId, request.body);
    response.status(201).json(device);
  } catch (error) {
    next(error);
  }
}

export async function deleteDevice(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(request);
    await deactivateDevice(userId, request.params.udId);
    response.status(204).end();
  } catch (error) {
    next(error);
  }
}
