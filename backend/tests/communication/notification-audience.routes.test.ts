import request from 'supertest';
import { app } from '../../src/app';
import { closeDatabase } from '../../src/config/db';
import { env } from '../../src/config/env';
import { findActiveUserById } from '../../src/modules/module07/auth/auth.repository';
import { listNotificationsForUser } from '../../src/modules/communication/communication.service';
import { createActiveTestUser, withTestBearerToken } from '../helpers/authentication';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  closeDatabase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/modules/communication/communication.socket', () => ({
  publishAnnouncement: jest.fn(),
  publishChatMessage: jest.fn(),
  publishNotification: jest.fn(),
}));

jest.mock('../../src/modules/communication/communication.service', () => ({
  createAnnouncement: jest.fn(),
  deactivateAnnouncement: jest.fn(),
  listActiveAnnouncements: jest.fn(),
  markAnnouncementRead: jest.fn(),
  countUnreadAnnouncements: jest.fn(),
  createNotification: jest.fn(),
  listNotificationsForUser: jest.fn(),
  readDisasterChatHistory: jest.fn(),
  readDisasterChatRoom: jest.fn(),
  sendDisasterChatMessage: jest.fn(),
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  ...jest.requireActual('../../src/modules/module07/auth/auth.repository'),
  findActiveUserById: jest.fn(),
}));

const mockListNotificationsForUser = jest.mocked(listNotificationsForUser);
const mockFindActiveUserById = jest.mocked(findActiveUserById);
const originalNodeEnv = env.NODE_ENV;

const notificationPage = {
  items: [
    {
      nfId: 10,
      createdBy: 7,
      createdAt: '2026-01-01T10:00:00.000Z',
      message: 'Civilian notice',
      event: 'Announcement' as const,
      anId: null,
      diId: null,
      inId: null,
      audiences: ['All' as const, 'Civilian' as const],
    },
  ],
  pagination: { nextCursor: null, hasMore: false },
};

describe('M08 notification audience HTTP route', () => {
  beforeEach(() => {
    env.NODE_ENV = 'development';
    mockFindActiveUserById.mockResolvedValue(createActiveTestUser(7));
    mockListNotificationsForUser.mockResolvedValue(notificationPage);
  });

  afterEach(() => {
    env.NODE_ENV = originalNodeEnv;
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('lists only the current authenticated identity notification page', async () => {
    const response = await request(app)
      .get('/api/m08/notifications')
      .set(withTestBearerToken())
      .query({ limit: 10, cursor: 5 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(notificationPage);
    expect(mockListNotificationsForUser).toHaveBeenCalledWith(7, {
      limit: '10',
      cursor: '5',
    });
  });

  it('requires a bearer token for notification listing', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app).get('/api/m08/notifications');

    expect(response.status).toBe(401);
    expect(mockListNotificationsForUser).not.toHaveBeenCalled();
  });

  it('accepts an authenticated notification request outside development mode', async () => {
    env.NODE_ENV = 'production';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .get('/api/m08/notifications')
      .set(withTestBearerToken());

    expect(response.status).toBe(200);
    expect(mockListNotificationsForUser).toHaveBeenCalled();
  });
});
