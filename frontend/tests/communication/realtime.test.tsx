import { io, type Socket } from 'socket.io-client';
import { getAnnouncements, getNotifications } from '../../src/services/communicationApi';
import { connectToCommunicationRealtime } from '../../src/services/communicationRealtime';
import type { AnnouncementResponse, NotificationResponse } from '../../src/types/communication';

jest.mock('socket.io-client', () => ({ io: jest.fn() }));
jest.mock('../../src/module07/services/api', () => ({
  apiClient: { defaults: { baseURL: 'http://localhost:5000/api' } },
}));
jest.mock('../../src/services/communicationApi', () => ({
  getAnnouncements: jest.fn(),
  getNotifications: jest.fn(),
}));

const mockIo = jest.mocked(io);
const mockGetAnnouncements = jest.mocked(getAnnouncements);
const mockGetNotifications = jest.mocked(getNotifications);

describe('M08 announcement and notification realtime recovery', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('catches up from the last seen IDs after a Socket.IO reconnect', async () => {
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const socket = {
      on: jest.fn((event: string, handler: (...args: unknown[]) => void) => {
        handlers.set(event, handler);
      }),
      off: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn(),
    };
    mockIo.mockReturnValue(socket as unknown as Socket);
    const announcement: AnnouncementResponse = {
      anId: 12,
      createdBy: 7,
      createdAt: '2026-01-01T10:00:00.000Z',
      title: 'Update',
      message: 'New announcement',
      isActive: true,
      expiresAt: null,
    };
    const notification: NotificationResponse = {
      nfId: 18,
      createdBy: 7,
      createdAt: '2026-01-01T10:00:00.000Z',
      message: 'New notification',
      event: 'Announcement',
      anId: null,
      diId: null,
      inId: null,
      audiences: ['All'],
    };
    mockGetAnnouncements.mockResolvedValue({
      items: [announcement],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockGetNotifications.mockResolvedValue({
      items: [notification],
      pagination: { nextCursor: null, hasMore: false },
    });
    const onAnnouncement = jest.fn();
    const onAnnouncementDeactivated = jest.fn();
    const onNotification = jest.fn();
    const cleanup = connectToCommunicationRealtime({
      accessToken: 'test-token',
      announcementCursor: 11,
      notificationCursor: 17,
      onAnnouncement,
      onAnnouncementDeactivated,
      onNotification,
      onError: jest.fn(),
    });

    handlers.get('connect')?.();
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(mockGetAnnouncements).toHaveBeenCalledWith(11);
    expect(mockGetNotifications).toHaveBeenCalledWith(17);
    expect(onAnnouncement).toHaveBeenCalledWith(announcement);
    expect(onNotification).toHaveBeenCalledWith(notification);
    handlers.get('announcement:deactivated')?.({ anId: 12 });
    expect(onAnnouncementDeactivated).toHaveBeenCalledWith(12);
    cleanup();
    expect(socket.disconnect).toHaveBeenCalled();
  });
});
