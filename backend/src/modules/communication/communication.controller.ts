import type { Request, Response } from 'express';
import { env } from '../../config/env';
import {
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
  publishChatMessage,
  publishNotification,
} from './communication.socket';
import { parsePositiveId } from './communication.validation';

class DevelopmentIdentityRequiredError extends Error {
  readonly statusCode = 401;
  readonly code = 'DEVELOPMENT_IDENTITY_REQUIRED';

  constructor() {
    super('A development identity is required for this communication request.');
    this.name = 'DevelopmentIdentityRequiredError';
  }
}

// This is a development identity shim, not authentication; production always rejects the header.
function getDevelopmentUserId(request: Request): number {
  if (env.NODE_ENV !== 'development') {
    throw new DevelopmentIdentityRequiredError();
  }

  const userId = request.get('X-Dev-User-Id');
  if (!userId) {
    throw new DevelopmentIdentityRequiredError();
  }
  return parsePositiveId(userId);
}

export async function getDisasterChatRoom(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const room = await readDisasterChatRoom(request.params.diId);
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
    const senderId = getDevelopmentUserId(request);
    const message = await sendDisasterChatMessage(
      request.params.diId,
      senderId,
      request.body?.message,
    );
    publishChatMessage(request.params.diId, message);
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
    const readerId = getDevelopmentUserId(request);
    const history = await readDisasterChatHistory(request.params.diId, readerId, {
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
    const creatorId = getDevelopmentUserId(request);
    const announcement = await createAnnouncement(creatorId, request.body);
    // Emit only after the insert has committed and the HTTP service returned the DTO.
    publishAnnouncement(announcement);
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
    const actorId = getDevelopmentUserId(request);
    await deactivateAnnouncement(actorId, request.params.anId);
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
    const readerId = getDevelopmentUserId(request);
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
    const readerId = getDevelopmentUserId(request);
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
    const creatorId = getDevelopmentUserId(request);
    const notification = await createNotification(creatorId, request.body);
    // Await audience lookup before responding so delivery is based on committed data.
    await publishNotification(notification);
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
    const userId = getDevelopmentUserId(request);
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
    const userId = getDevelopmentUserId(request);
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
    const userId = getDevelopmentUserId(request);
    await deactivateDevice(userId, request.params.udId);
    response.status(204).end();
  } catch (error) {
    next(error);
  }
}
