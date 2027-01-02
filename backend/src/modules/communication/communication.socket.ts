import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { env } from '../../config/env';
import { findActiveUserById } from '../module07/auth/auth.repository';
import { verifyAccessToken } from '../module07/auth/auth.token';
import {
  disasterExists,
  findChatRoomByDisasterId,
  findNotificationRecipientIds,
  userCanAccessDisasterChat,
} from './communication.repository';
import type {
  AnnouncementResponse,
  ChatMessageResponse,
  NotificationResponse,
} from './communication.types';
import { parsePositiveId } from './communication.validation';

type SocketAcknowledgement = (result: { ok: boolean; error?: string }) => void;

function disasterRoomName(disasterId: number): string {
  return `disaster:${disasterId}`;
}

function userRoomName(userId: number): string {
  return `user:${userId}`;
}

function readDisasterId(payload: unknown): number {
  if (typeof payload !== 'object' || payload === null || !('diId' in payload)) {
    throw new Error('A disaster ID is required.');
  }
  return parsePositiveId(payload.diId);
}

async function joinDisasterRoom(
  socket: Socket,
  payload: unknown,
  acknowledge?: SocketAcknowledgement,
): Promise<void> {
  try {
    const disasterId = readDisasterId(payload);
    if (!(await disasterExists(disasterId))) {
      throw new Error('Disaster was not found.');
    }
    const userId = socket.data.userId;
    const role = socket.data.role;
    if (
      typeof userId !== 'number' ||
      (role !== 'Administrator' &&
        role !== 'Civilian' &&
        role !== 'Government_Officer' &&
        role !== 'Emergency_Team') ||
      !(await userCanAccessDisasterChat(userId, role, disasterId))
    ) {
      throw new Error('User is not assigned to this disaster chat.');
    }

    const room = await findChatRoomByDisasterId(disasterId);
    if (!room || room.diId !== disasterId) {
      throw new Error('Chat room was not found for this disaster.');
    }

    await socket.join(disasterRoomName(disasterId));
    acknowledge?.({ ok: true });
  } catch {
    // Keep database details out of Socket.IO acknowledgements.
    acknowledge?.({ ok: false, error: 'Unable to join this disaster chat room.' });
  }
}

async function leaveDisasterRoom(
  socket: Socket,
  payload: unknown,
  acknowledge?: SocketAcknowledgement,
): Promise<void> {
  try {
    const disasterId = readDisasterId(payload);
    await socket.leave(disasterRoomName(disasterId));
    acknowledge?.({ ok: true });
  } catch {
    acknowledge?.({ ok: false, error: 'Unable to leave this disaster chat room.' });
  }
}

let communicationIo: Server | undefined;

export function attachCommunicationSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: (
        origin: string | undefined,
        callback: (error: Error | null, allow?: boolean) => void,
      ): void => {
        if (!origin || env.SOCKET_CORS_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Socket.IO origin is not allowed.'));
      },
      methods: ['GET', 'POST'],
    },
  });
  communicationIo = io;

  io.use((socket, next): void => {
    void (async (): Promise<void> => {
      try {
        const accessToken = socket.handshake.auth?.accessToken;
        if (typeof accessToken !== 'string' || accessToken.length === 0) {
          throw new Error('Missing access token.');
        }

        const tokenUser = verifyAccessToken(accessToken);
        const activeUser = await findActiveUserById(tokenUser.userId);
        if (!activeUser) {
          throw new Error('Inactive account.');
        }

        // Use the active account row, not client-supplied room or identity fields.
        socket.data.userId = activeUser.U_ID;
        socket.data.role = activeUser.UserType;
        next();
      } catch {
        next(new Error('Unauthorized'));
      }
    })();
  });

  io.on('connection', (socket) => {
    const userId: unknown = socket.data.userId;
    if (typeof userId === 'number' && Number.isSafeInteger(userId) && userId > 0) {
      // The server derives this room from the authenticated identity; clients cannot select it.
      void socket.join(userRoomName(userId));
    }

    // Clients may join/leave only a room name derived from a validated disaster ID.
    socket.on('chat:join', (payload: unknown, acknowledge?: SocketAcknowledgement) => {
      void joinDisasterRoom(socket, payload, acknowledge);
    });
    socket.on('chat:leave', (payload: unknown, acknowledge?: SocketAcknowledgement) => {
      void leaveDisasterRoom(socket, payload, acknowledge);
    });
  });

  return io;
}

// HTTP remains the only message-write path; publish only after its database insert succeeds.
export function publishChatMessage(disasterId: unknown, message: ChatMessageResponse): void {
  if (!communicationIo) {
    throw new Error('Communication Socket.IO server has not been initialized.');
  }

  const id = parsePositiveId(disasterId);
  communicationIo.to(disasterRoomName(id)).emit('chat:new-message', message);
}

export async function publishNotification(notification: NotificationResponse): Promise<void> {
  if (!communicationIo) {
    throw new Error('Communication Socket.IO server has not been initialized.');
  }

  // Recheck the committed audience policy and emit only to server-derived user rooms.
  const recipientIds = await findNotificationRecipientIds(notification.audiences);
  for (const recipientId of recipientIds) {
    communicationIo.to(userRoomName(recipientId)).emit('notification:new', notification);
  }
}

export function publishAnnouncement(announcement: AnnouncementResponse): void {
  if (!communicationIo) {
    throw new Error('Communication Socket.IO server has not been initialized.');
  }

  // Announcements are global in the current schema, so emit only to authenticated sockets.
  communicationIo.emit('announcement:new', announcement);
}

export function publishAnnouncementDeactivated(announcementId: unknown): void {
  if (!communicationIo) {
    throw new Error('Communication Socket.IO server has not been initialized.');
  }
  communicationIo.emit('announcement:deactivated', { anId: parsePositiveId(announcementId) });
}

export function closeCommunicationSocket(onClosed: () => void): void {
  if (!communicationIo) {
    onClosed();
    return;
  }

  const io = communicationIo;
  communicationIo = undefined;
  io.close(onClosed);
}
