import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { env } from '../../config/env';
import { disasterExists, findChatRoomByDisasterId, userExists } from './communication.repository';
import type { ChatMessageResponse } from './communication.types';
import { parsePositiveId, requireExistingReference } from './communication.validation';

type SocketAcknowledgement = (result: { ok: boolean; error?: string }) => void;

function disasterRoomName(disasterId: number): string {
  return `disaster:${disasterId}`;
}

function readDisasterId(payload: unknown): number {
  if (typeof payload !== 'object' || payload === null || !('diId' in payload)) {
    throw new Error('A disaster ID is required.');
  }
  return parsePositiveId(payload.diId);
}

// Socket identity is only available as a development test shim until the auth module is integrated.
async function resolveDevelopmentUserId(identity: unknown): Promise<number> {
  if (env.NODE_ENV !== 'development') {
    throw new Error('Socket authentication is unavailable outside development mode.');
  }
  return requireExistingReference(identity, userExists);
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
    cors: { origin: '*', methods: ['GET', 'POST'] },
  });
  communicationIo = io;

  io.use((socket, next) => {
    void resolveDevelopmentUserId(socket.handshake.auth?.devUserId)
      .then((userId) => {
        socket.data.userId = userId;
        next();
      })
      .catch(() => {
        next(new Error('Unauthorized'));
      });
  });

  io.on('connection', (socket) => {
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

export function closeCommunicationSocket(onClosed: () => void): void {
  if (!communicationIo) {
    onClosed();
    return;
  }

  const io = communicationIo;
  communicationIo = undefined;
  io.close(onClosed);
}
