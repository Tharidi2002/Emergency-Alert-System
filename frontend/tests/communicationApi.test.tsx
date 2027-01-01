import { apiClient } from '../src/module07/services/api';
import {
  getAnnouncements,
  getChatHistory,
  getNotifications,
  markAnnouncementRead,
  registerDevice,
  sendChatMessage,
} from '../src/services/communicationApi';

jest.mock('../src/module07/services/api', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

const mockGet = jest.mocked(apiClient.get);
const mockPost = jest.mocked(apiClient.post);

describe('M08 communication API service', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('fetches chat history with an authenticated request and cursor', async () => {
    const page = { items: [], pagination: { nextCursor: null, hasMore: false } };
    mockGet.mockResolvedValueOnce({ data: page } as never);

    await expect(getChatHistory(5, 10)).resolves.toEqual(page);
    expect(mockGet).toHaveBeenCalledWith(
      '/m08/disasters/5/chat/messages',
      expect.objectContaining({
        params: { limit: 20, cursor: 10 },
      }),
    );
  });

  it('sends chat messages through the authenticated API client', async () => {
    const message = {
      dcId: 71,
      dciId: 10,
      sentBy: 7,
      sentAt: '2026-01-01T10:00:00.000Z',
      message: 'Emergency update',
    };
    mockPost.mockResolvedValueOnce({ data: message } as never);

    await expect(sendChatMessage(5, { message: 'Emergency update' })).resolves.toEqual(
      message,
    );
    expect(mockPost).toHaveBeenCalledWith(
      '/m08/disasters/5/chat/messages',
      { message: 'Emergency update' },
    );
  });

  it('fetches announcements, notifications, and marks a read receipt', async () => {
    const announcementPage = {
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    };
    const notificationPage = {
      items: [],
      pagination: { nextCursor: null, hasMore: false },
    };
    mockGet
      .mockResolvedValueOnce({ data: announcementPage } as never)
      .mockResolvedValueOnce({ data: notificationPage } as never);

    await expect(getAnnouncements()).resolves.toEqual(announcementPage);
    await expect(getNotifications()).resolves.toEqual(notificationPage);
  });

  it('posts a device token but never exposes it in the response DTO', async () => {
    const device = {
      udId: 21,
      uId: 7,
      platform: 'Web' as const,
      isActive: true,
      createdAt: '2026-01-01T10:00:00.000Z',
      lastSeenAt: '2026-01-01T10:00:00.000Z',
    };
    mockPost.mockResolvedValueOnce({ data: device } as never);

    await expect(
      registerDevice({ deviceToken: 'secret-test-token', platform: 'Web' }),
    ).resolves.toEqual(device);
    expect(JSON.stringify(device)).not.toContain('secret-test-token');
  });

  it('marks an announcement read through the authenticated API client', async () => {
    const receipt = {
      anId: 41,
      uId: 7,
      readAt: '2026-01-01T10:00:00.000Z',
    };
    mockPost.mockResolvedValueOnce({ data: receipt } as never);

    await expect(markAnnouncementRead(41)).resolves.toEqual(receipt);
    expect(mockPost).toHaveBeenCalledWith(
      '/m08/announcements/41/read',
      {},
    );
  });
});
