import request from 'supertest';
import { app } from '../../src/app';
import { closeDatabase } from '../../src/config/db';
import { env } from '../../src/config/env';
import { findActiveUserById } from '../../src/modules/module07/auth/auth.repository';
import {
  readDisasterChatHistory,
  sendDisasterChatMessage,
} from '../../src/modules/communication/communication.service';
import { publishChatMessage } from '../../src/modules/communication/communication.socket';
import { createActiveTestUser, withTestBearerToken } from '../helpers/authentication';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  closeDatabase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/modules/communication/communication.service', () => ({
  readDisasterChatRoom: jest.fn(),
  readDisasterChatHistory: jest.fn(),
  sendDisasterChatMessage: jest.fn(),
}));

jest.mock('../../src/modules/communication/communication.socket', () => ({
  publishChatMessage: jest.fn(),
}));

jest.mock('../../src/modules/module07/auth/auth.repository', () => ({
  ...jest.requireActual('../../src/modules/module07/auth/auth.repository'),
  findActiveUserById: jest.fn(),
}));

const mockSendDisasterChatMessage = jest.mocked(sendDisasterChatMessage);
const mockReadDisasterChatHistory = jest.mocked(readDisasterChatHistory);
const mockPublishChatMessage = jest.mocked(publishChatMessage);
const mockFindActiveUserById = jest.mocked(findActiveUserById);
const originalNodeEnv = env.NODE_ENV;

const sentMessage = {
  dcId: 71,
  dciId: 15,
  sentBy: 8,
  sentAt: '2026-01-01T10:01:00.000Z',
  message: 'Hello responders.',
};

describe('M08 chat message HTTP routes', () => {
  beforeEach(() => {
    env.NODE_ENV = 'development';
    mockFindActiveUserById.mockResolvedValue(createActiveTestUser(8, 'Emergency_Team'));
    mockSendDisasterChatMessage.mockResolvedValue(sentMessage);
    mockReadDisasterChatHistory.mockResolvedValue({
      items: [sentMessage],
      pagination: { nextCursor: null, hasMore: false },
    });
  });

  afterEach(() => {
    env.NODE_ENV = originalNodeEnv;
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('sends a message using the authenticated identity and ignores client SentBy', async () => {
    const response = await request(app)
      .post('/api/m08/disasters/27/chat/messages')
      .set(withTestBearerToken(8, 'Emergency_Team'))
      .send({ message: 'Hello responders.', sentBy: 999 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(sentMessage);
    expect(mockSendDisasterChatMessage).toHaveBeenCalledWith(
      '27',
      { userId: 8, role: 'Emergency_Team' },
      'Hello responders.',
    );
    expect(mockPublishChatMessage).toHaveBeenCalledWith('27', sentMessage);
  });

  it('does not publish an event when message persistence fails', async () => {
    mockSendDisasterChatMessage.mockRejectedValueOnce(new Error('database operation failed'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/disasters/27/chat/messages')
      .set(withTestBearerToken(8, 'Emergency_Team'))
      .send({ message: 'Hello responders.' });

    expect(response.status).toBe(500);
    expect(mockPublishChatMessage).not.toHaveBeenCalled();
  });

  it('reports realtime degradation without misreporting a committed message as failed', async () => {
    mockPublishChatMessage.mockImplementationOnce(() => {
      throw new Error('socket unavailable');
    });
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/disasters/27/chat/messages')
      .set(withTestBearerToken(8, 'Emergency_Team'))
      .send({ message: 'Hello responders.' });

    expect(response.status).toBe(201);
    expect(response.headers['x-m08-realtime-status']).toBe('publish-failed');
    expect(response.body).toEqual(sentMessage);
    expect(errorLog.mock.calls.flat().join(' ')).not.toContain('Hello responders.');
  });

  it('requires a bearer token', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/disasters/27/chat/messages')
      .send({ message: 'Hello responders.' });

    expect(response.status).toBe(401);
    expect(mockSendDisasterChatMessage).not.toHaveBeenCalled();
  });

  it('accepts a valid bearer token outside development mode', async () => {
    env.NODE_ENV = 'production';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/disasters/27/chat/messages')
      .set(withTestBearerToken(8, 'Emergency_Team'))
      .send({ message: 'Hello responders.' });

    expect(response.status).toBe(201);
    expect(mockSendDisasterChatMessage).toHaveBeenCalled();
  });

  it('returns paginated chat history for an authenticated user', async () => {
    const response = await request(app)
      .get('/api/m08/disasters/27/chat/messages')
      .set(withTestBearerToken(8, 'Emergency_Team'))
      .query({ limit: 10, cursor: 15 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      items: [sentMessage],
      pagination: { nextCursor: null, hasMore: false },
    });
    expect(mockReadDisasterChatHistory).toHaveBeenCalledWith(
      '27',
      { userId: 8, role: 'Emergency_Team' },
      {
      limit: '10',
      cursor: '15',
      },
    );
  });
});
