import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../../src/config/db';
import { env } from '../../src/config/env';
import { findActiveUserById } from '../../src/modules/module07/auth/auth.repository';
import { createActiveTestUser, createTestAccessToken } from '../helpers/authentication';
import {
  attachCommunicationSocket,
  closeCommunicationSocket,
  publishAnnouncement,
  publishAnnouncementDeactivated,
  publishChatMessage,
  publishNotification,
} from '../../src/modules/communication/communication.socket';
import type {
  AnnouncementResponse,
  ChatMessageResponse,
  NotificationResponse,
} from '../../src/modules/communication/communication.types';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  ...jest.requireActual('../../src/modules/module07/auth/auth.repository'),
  findActiveUserById: jest.fn(),
}));

jest.mock('socket.io', () => ({
  Server: jest.fn().mockImplementation(() => ({
    use: jest.fn(),
    on: jest.fn(),
    emit: jest.fn(),
    to: jest.fn(() => ({ emit: jest.fn() })),
    close: jest.fn((callback: () => void) => callback()),
  })),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);
const mockFindActiveUserById = jest.mocked(findActiveUserById);
const mockServerConstructor = jest.mocked(Server);
const originalSocketCorsOrigins = env.SOCKET_CORS_ORIGINS;

interface FakeIoServer {
  use: jest.Mock;
  on: jest.Mock;
  emit: jest.Mock;
  to: jest.Mock;
  close: jest.Mock;
}

interface FakeSocketCallbacks {
  [event: string]: (payload: unknown, acknowledge?: (result: unknown) => void) => void;
}

function createDbRow(values: Record<string, string | number | Date | null>): RowDataPacket {
  return { constructor: { name: 'RowDataPacket' }, ...values };
}

function createFakeSocket(): { socket: Socket; callbacks: FakeSocketCallbacks } {
  const callbacks: FakeSocketCallbacks = {};
  const socket = {
    handshake: { auth: { accessToken: createTestAccessToken(7) } },
    data: {},
    on: jest.fn((event: string, callback: FakeSocketCallbacks[string]) => {
      callbacks[event] = callback;
    }),
    join: jest.fn().mockResolvedValue(undefined),
    leave: jest.fn().mockResolvedValue(undefined),
    emit: jest.fn(),
  };
  return { socket: socket as unknown as Socket, callbacks };
}

function getFakeIo(): FakeIoServer {
  return mockServerConstructor.mock.results[0].value as unknown as FakeIoServer;
}

function getAuthenticationMiddleware(
  fakeIo: FakeIoServer,
): (socket: Socket, next: (error?: Error) => void) => void {
  return fakeIo.use.mock.calls[0][0] as (socket: Socket, next: (error?: Error) => void) => void;
}

function getConnectionHandler(fakeIo: FakeIoServer): (socket: Socket) => void {
  return fakeIo.on.mock.calls[0][1] as (socket: Socket) => void;
}

describe('M08 Socket.IO communication server', () => {
  afterEach(() => {
    closeCommunicationSocket(() => undefined);
    mockExecuteDatabaseQuery.mockReset();
    mockFindActiveUserById.mockReset();
    mockServerConstructor.mockClear();
    env.SOCKET_CORS_ORIGINS = originalSocketCorsOrigins;
  });

  it('allows configured browser origins and originless native clients only', () => {
    env.SOCKET_CORS_ORIGINS = ['https://app.example'];
    attachCommunicationSocket(createServer());
    const options = mockServerConstructor.mock.calls[0][1] as unknown as {
      cors: {
        origin: (
          origin: string | undefined,
          callback: (error: Error | null, allow?: boolean) => void,
        ) => void;
      };
    };
    const configured = jest.fn();
    const native = jest.fn();
    const rejected = jest.fn();

    options.cors.origin('https://app.example', configured);
    options.cors.origin(undefined, native);
    options.cors.origin('https://untrusted.example', rejected);

    expect(configured).toHaveBeenCalledWith(null, true);
    expect(native).toHaveBeenCalledWith(null, true);
    expect(rejected).toHaveBeenCalledWith(new Error('Socket.IO origin is not allowed.'));
  });

  it('authenticates the verified bearer token against the active user account', async () => {
    mockFindActiveUserById.mockResolvedValue(createActiveTestUser(7));
    const httpServer = createServer();
    attachCommunicationSocket(httpServer);
    const fakeIo = getFakeIo();
    const next = jest.fn();
    const { socket } = createFakeSocket();

    getAuthenticationMiddleware(fakeIo)(socket, next);
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(mockFindActiveUserById).toHaveBeenCalledWith(7);
    expect(socket.data.userId).toBe(7);
    expect(next).toHaveBeenCalledWith();
  });

  it('joins each authenticated socket to only its server-derived user room', () => {
    attachCommunicationSocket(createServer());
    const { socket } = createFakeSocket();
    socket.data.userId = 7;

    getConnectionHandler(getFakeIo())(socket);

    expect(socket.join).toHaveBeenCalledWith('user:7');
  });

  it('rejoins the server-derived user room on a new connection', () => {
    attachCommunicationSocket(createServer());
    const connectionHandler = getConnectionHandler(getFakeIo());
    const first = createFakeSocket();
    const second = createFakeSocket();
    first.socket.data.userId = 7;
    second.socket.data.userId = 7;

    connectionHandler(first.socket);
    connectionHandler(second.socket);

    expect(first.socket.join).toHaveBeenCalledWith('user:7');
    expect(second.socket.join).toHaveBeenCalledWith('user:7');
  });

  it('rejects socket connections when the bearer token is missing', async () => {
    const httpServer = createServer();
    attachCommunicationSocket(httpServer);
    const next = jest.fn();
    const { socket } = createFakeSocket();
    socket.handshake.auth = {};

    getAuthenticationMiddleware(getFakeIo())(socket, next);
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(next).toHaveBeenCalledWith(new Error('Unauthorized'));
    expect(mockFindActiveUserById).not.toHaveBeenCalled();
  });

  it('rejects a bearer token when its account is no longer active', async () => {
    mockFindActiveUserById.mockResolvedValue(null);
    attachCommunicationSocket(createServer());
    const next = jest.fn();
    const { socket } = createFakeSocket();

    getAuthenticationMiddleware(getFakeIo())(socket, next);
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(next).toHaveBeenCalledWith(new Error('Unauthorized'));
  });

  it('joins only a room backed by the requested existing disaster', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ DI_ID: 5 })])
      .mockResolvedValueOnce([
        createDbRow({
          DCI_ID: 10,
          DI_ID: 5,
          StartedAt: new Date('2026-01-01T10:00:00.000Z'),
          EndedAt: null,
        }),
      ]);
    attachCommunicationSocket(createServer());
    const { socket, callbacks } = createFakeSocket();
    socket.data.userId = 7;
    socket.data.role = 'Administrator';
    getConnectionHandler(getFakeIo())(socket);
    const acknowledge = jest.fn();

    const completed = new Promise<unknown>((resolve) => {
      callbacks['chat:join']({ diId: 5 }, resolve);
    });

    await expect(completed).resolves.toEqual({ ok: true });
    expect(socket.join).toHaveBeenCalledWith('disaster:5');
    expect(acknowledge).not.toHaveBeenCalled();
  });

  it('rejects joining a nonexistent disaster and does not join any room', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);
    attachCommunicationSocket(createServer());
    const { socket, callbacks } = createFakeSocket();
    getConnectionHandler(getFakeIo())(socket);

    const completed = new Promise<unknown>((resolve) => {
      callbacks['chat:join']({ diId: 999 }, resolve);
    });

    await expect(completed).resolves.toEqual({
      ok: false,
      error: 'Unable to join this disaster chat room.',
    });
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('rejects a responder who is not assigned to the requested disaster', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ DI_ID: 5 })])
      .mockResolvedValueOnce([]);
    attachCommunicationSocket(createServer());
    const { socket, callbacks } = createFakeSocket();
    socket.data.userId = 7;
    socket.data.role = 'Emergency_Team';
    getConnectionHandler(getFakeIo())(socket);

    const completed = new Promise<unknown>((resolve) => {
      callbacks['chat:join']({ diId: 5 }, resolve);
    });

    await expect(completed).resolves.toEqual({
      ok: false,
      error: 'Unable to join this disaster chat room.',
    });
    expect(socket.join).not.toHaveBeenCalledWith('disaster:5');
  });

  it('leaves only the room derived from a validated disaster ID', async () => {
    attachCommunicationSocket(createServer());
    const { socket, callbacks } = createFakeSocket();
    getConnectionHandler(getFakeIo())(socket);

    const completed = new Promise<unknown>((resolve) => {
      callbacks['chat:leave']({ diId: 5 }, resolve);
    });

    await expect(completed).resolves.toEqual({ ok: true });
    expect(socket.leave).toHaveBeenCalledWith('disaster:5');
  });

  it('publishes the accepted HTTP message only to its disaster room', () => {
    attachCommunicationSocket(createServer());
    const fakeIo = getFakeIo();
    const message: ChatMessageResponse = {
      dcId: 71,
      dciId: 10,
      sentBy: 7,
      sentAt: '2026-01-01T10:01:00.000Z',
      message: 'Test',
    };

    publishChatMessage(5, message);

    expect(fakeIo.to).toHaveBeenCalledWith('disaster:5');
    expect(fakeIo.to.mock.results[0].value.emit).toHaveBeenCalledWith('chat:new-message', message);
  });

  it('publishes a committed notification once to each matching user room', async () => {
    attachCommunicationSocket(createServer());
    const fakeIo = getFakeIo();
    mockExecuteDatabaseQuery.mockResolvedValueOnce([
      createDbRow({ U_ID: 7 }),
      createDbRow({ U_ID: 8 }),
    ]);
    const notification: NotificationResponse = {
      nfId: 52,
      createdBy: 7,
      createdAt: '2026-01-01T10:00:00.000Z',
      message: 'Targeted notice',
      event: 'Announcement',
      anId: null,
      diId: null,
      inId: null,
      audiences: ['Civilian'],
    };

    await publishNotification(notification);

    expect(fakeIo.to).toHaveBeenCalledWith('user:7');
    expect(fakeIo.to).toHaveBeenCalledWith('user:8');
    expect(fakeIo.to).not.toHaveBeenCalledWith('user:999');
  });

  it('broadcasts an accepted global announcement to authenticated sockets', () => {
    attachCommunicationSocket(createServer());
    const fakeIo = getFakeIo();
    const announcement: AnnouncementResponse = {
      anId: 41,
      createdBy: 7,
      createdAt: '2026-01-01T10:00:00.000Z',
      title: 'Emergency update',
      message: 'Teams are responding.',
      isActive: true,
      expiresAt: null,
    };

    publishAnnouncement(announcement);

    expect(fakeIo.emit).toHaveBeenCalledWith('announcement:new', announcement);
  });

  it('broadcasts announcement deactivation so connected clients can remove it', () => {
    attachCommunicationSocket(createServer());
    const fakeIo = getFakeIo();

    publishAnnouncementDeactivated(41);

    expect(fakeIo.emit).toHaveBeenCalledWith('announcement:deactivated', { anId: 41 });
  });

  it('does not emit a notification event after recipient lookup fails', async () => {
    attachCommunicationSocket(createServer());
    const fakeIo = getFakeIo();
    mockExecuteDatabaseQuery.mockRejectedValueOnce(new Error('database detail'));
    const notification: NotificationResponse = {
      nfId: 52,
      createdBy: 7,
      createdAt: '2026-01-01T10:00:00.000Z',
      message: 'Targeted notice',
      event: 'Announcement',
      anId: null,
      diId: null,
      inId: null,
      audiences: ['Civilian'],
    };

    await expect(publishNotification(notification)).rejects.toBeInstanceOf(Error);
    expect(fakeIo.to).not.toHaveBeenCalled();
  });
});
