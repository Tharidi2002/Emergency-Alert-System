import request from 'supertest';
import { app } from '../../src/app';
import { closeDatabase } from '../../src/config/db';
import { env } from '../../src/config/env';
import { findActiveUserById } from '../../src/modules/module07/auth/auth.repository';
import {
  publishAnnouncement,
  publishAnnouncementDeactivated,
  publishNotification,
} from '../../src/modules/communication/communication.socket';
import { createActiveTestUser, withTestBearerToken } from '../helpers/authentication';
import {
  countUnreadAnnouncements,
  createAnnouncement,
  createNotification,
  deactivateAnnouncement,
  listActiveAnnouncements,
  markAnnouncementRead,
} from '../../src/modules/communication/communication.service';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  closeDatabase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/modules/communication/communication.socket', () => ({
  publishAnnouncement: jest.fn(),
  publishAnnouncementDeactivated: jest.fn(),
  publishChatMessage: jest.fn(),
  publishNotification: jest.fn(),
}));

jest.mock('../../src/modules/communication/communication.service', () => ({
  readDisasterChatRoom: jest.fn(),
  readDisasterChatHistory: jest.fn(),
  sendDisasterChatMessage: jest.fn(),
  createAnnouncement: jest.fn(),
  createNotification: jest.fn(),
  listActiveAnnouncements: jest.fn(),
  deactivateAnnouncement: jest.fn(),
  markAnnouncementRead: jest.fn(),
  countUnreadAnnouncements: jest.fn(),
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  ...jest.requireActual('../../src/modules/module07/auth/auth.repository'),
  findActiveUserById: jest.fn(),
}));

const mockFindActiveUserById = jest.mocked(findActiveUserById);
const mockPublishAnnouncement = jest.mocked(publishAnnouncement);
const mockPublishAnnouncementDeactivated = jest.mocked(publishAnnouncementDeactivated);
const mockPublishNotification = jest.mocked(publishNotification);
const mockCreateAnnouncement = jest.mocked(createAnnouncement);
const mockCreateNotification = jest.mocked(createNotification);
const mockListActiveAnnouncements = jest.mocked(listActiveAnnouncements);
const mockDeactivateAnnouncement = jest.mocked(deactivateAnnouncement);
const mockMarkAnnouncementRead = jest.mocked(markAnnouncementRead);
const mockCountUnreadAnnouncements = jest.mocked(countUnreadAnnouncements);
const originalNodeEnv = env.NODE_ENV;

const announcement = {
  anId: 41,
  createdBy: 7,
  createdAt: '2026-01-01T10:00:00.000Z',
  title: 'Emergency update',
  message: 'Teams are responding.',
  isActive: true,
  expiresAt: null,
};
const announcementRead = {
  anId: 41,
  uId: 7,
  readAt: '2026-01-01T10:00:00.000Z',
};
const notification = {
  nfId: 52,
  createdBy: 7,
  createdAt: '2026-01-01T10:00:00.000Z',
  message: 'Test notification',
  event: 'Announcement' as const,
  anId: 41,
  diId: null,
  inId: null,
  audiences: ['Administrator' as const],
};

describe('M08 announcement HTTP routes', () => {
  beforeEach(() => {
    env.NODE_ENV = 'development';
    mockFindActiveUserById.mockResolvedValue(createActiveTestUser(7));
    mockCreateAnnouncement.mockResolvedValue(announcement);
    mockCreateNotification.mockResolvedValue(notification);
    mockListActiveAnnouncements.mockResolvedValue({
      items: [announcement],
      pagination: { nextCursor: null, hasMore: false },
    });
    mockDeactivateAnnouncement.mockResolvedValue(undefined);
    mockMarkAnnouncementRead.mockResolvedValue(announcementRead);
    mockCountUnreadAnnouncements.mockResolvedValue(3);
  });

  afterEach(() => {
    env.NODE_ENV = originalNodeEnv;
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('creates an announcement with the authenticated identity and ignores body creator IDs', async () => {
    const response = await request(app)
      .post('/api/m08/announcements')
      .set(withTestBearerToken())
      .send({ title: 'Emergency update', message: 'Teams are responding.', createdBy: 999 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(announcement);
    expect(mockCreateAnnouncement).toHaveBeenCalledWith(7, {
      title: 'Emergency update',
      message: 'Teams are responding.',
      createdBy: 999,
    });
  });

  it('reports announcement publish failure without changing the committed create result', async () => {
    mockPublishAnnouncement.mockImplementationOnce(() => {
      throw new Error('socket unavailable');
    });
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/announcements')
      .set(withTestBearerToken())
      .send({ title: 'Emergency update', message: announcement.message });

    expect(response.status).toBe(201);
    expect(response.headers['x-m08-realtime-status']).toBe('publish-failed');
    expect(response.body).toEqual(announcement);
    expect(errorLog.mock.calls.flat().join(' ')).not.toContain(announcement.message);
  });

  it('requires a bearer token for announcement writes', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/announcements')
      .send({ message: 'No user identity' });

    expect(response.status).toBe(401);
    expect(mockCreateAnnouncement).not.toHaveBeenCalled();
  });

  it('accepts a valid bearer token outside development mode', async () => {
    env.NODE_ENV = 'production';

    const response = await request(app)
      .post('/api/m08/announcements')
      .set(withTestBearerToken())
      .send({ title: 'Emergency update', message: 'Must not create' });

    expect(response.status).toBe(201);
    expect(mockCreateAnnouncement).toHaveBeenCalled();
  });

  it('lists global announcements with pagination and no user-selected audience', async () => {
    const response = await request(app)
      .get('/api/m08/announcements')
      .set(withTestBearerToken())
      .query({ limit: 10, cursor: 15, audience: 'All' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      items: [announcement],
      pagination: { nextCursor: null, hasMore: false },
    });
    expect(mockListActiveAnnouncements).toHaveBeenCalledWith({
      limit: '10',
      cursor: '15',
    });
  });

  it('requires a bearer token to deactivate an announcement', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app).patch('/api/m08/announcements/41/deactivate');

    expect(response.status).toBe(401);
    expect(mockDeactivateAnnouncement).not.toHaveBeenCalled();
  });

  it('deactivates an announcement without exposing a response body', async () => {
    const response = await request(app)
      .patch('/api/m08/announcements/41/deactivate')
      .set(withTestBearerToken());

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(mockDeactivateAnnouncement).toHaveBeenCalledWith(7, '41');
  });

  it('reports deactivation publish failure without changing the committed response', async () => {
    mockPublishAnnouncementDeactivated.mockImplementationOnce(() => {
      throw new Error('socket unavailable');
    });
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .patch('/api/m08/announcements/41/deactivate')
      .set(withTestBearerToken());

    expect(response.status).toBe(204);
    expect(response.headers['x-m08-realtime-status']).toBe('publish-failed');
    expect(mockDeactivateAnnouncement).toHaveBeenCalledWith(7, '41');
    expect(errorLog.mock.calls.flat().join(' ')).not.toContain('socket unavailable');
  });

  it('marks an announcement read using the authenticated identity, not the body user ID', async () => {
    const response = await request(app)
      .post('/api/m08/announcements/41/read')
      .set(withTestBearerToken())
      .send({ uId: 999 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(announcementRead);
    expect(mockMarkAnnouncementRead).toHaveBeenCalledWith(7, '41');
  });

  it('requires a bearer token for announcement read state', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app).post('/api/m08/announcements/41/read');

    expect(response.status).toBe(401);
    expect(mockMarkAnnouncementRead).not.toHaveBeenCalled();
  });

  it('accepts authenticated announcement reads outside development mode', async () => {
    env.NODE_ENV = 'production';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/announcements/41/read')
      .set(withTestBearerToken());

    expect(response.status).toBe(200);
    expect(mockMarkAnnouncementRead).toHaveBeenCalled();
  });

  it('returns a user-specific unread count', async () => {
    const response = await request(app)
      .get('/api/m08/announcements/unread-count')
      .set(withTestBearerToken());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ unreadCount: 3 });
    expect(mockCountUnreadAnnouncements).toHaveBeenCalledWith(7);
  });

  it('rejects unread-count requests without a bearer token', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app).get('/api/m08/announcements/unread-count');

    expect(response.status).toBe(401);
    expect(mockCountUnreadAnnouncements).not.toHaveBeenCalled();
  });

  it('creates a notification using the authenticated identity and requested audience', async () => {
    const body = {
      message: 'Test notification',
      event: 'Announcement',
      anId: 41,
      audiences: ['Administrator'],
      createdBy: 999,
    };
    const response = await request(app)
      .post('/api/m08/notifications')
      .set(withTestBearerToken())
      .send(body);

    expect(response.status).toBe(201);
    expect(response.body).toEqual(notification);
    expect(mockCreateNotification).toHaveBeenCalledWith(7, body);
  });

  it('reports notification publish failure without misreporting the committed notification', async () => {
    mockPublishNotification.mockRejectedValueOnce(new Error('socket unavailable'));
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/notifications')
      .set(withTestBearerToken())
      .send({
        message: notification.message,
        event: notification.event,
        anId: notification.anId,
        audiences: notification.audiences,
      });

    expect(response.status).toBe(201);
    expect(response.headers['x-m08-realtime-status']).toBe('publish-failed');
    expect(response.body).toEqual(notification);
    expect(errorLog.mock.calls.flat().join(' ')).not.toContain(notification.message);
  });

  it('requires a bearer token for notification creation', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/notifications')
      .send({ message: 'Test', event: 'Announcement', audiences: ['Administrator'] });

    expect(response.status).toBe(401);
    expect(mockCreateNotification).not.toHaveBeenCalled();
  });

  it('accepts authenticated notification creation outside development mode', async () => {
    env.NODE_ENV = 'production';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/notifications')
      .set(withTestBearerToken())
      .send({ message: 'Test', event: 'Announcement', audiences: ['Administrator'] });

    expect(response.status).toBe(201);
    expect(mockCreateNotification).toHaveBeenCalled();
  });
});
