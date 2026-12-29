import request from 'supertest';
import { app } from '../src/app';
import { closeDatabase } from '../src/config/db';
import { env } from '../src/config/env';
import {
  readDisasterChatHistory,
  sendDisasterChatMessage,
} from '../src/modules/communication/communication.service';

jest.mock('../src/config/db', () => ({
  ...jest.requireActual('../src/config/db'),
  closeDatabase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/modules/communication/communication.service', () => ({
  readDisasterChatRoom: jest.fn(),
  readDisasterChatHistory: jest.fn(),
  sendDisasterChatMessage: jest.fn(),
}));

const mockSendDisasterChatMessage = jest.mocked(sendDisasterChatMessage);
const mockReadDisasterChatHistory = jest.mocked(readDisasterChatHistory);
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

  it('sends a message using the development identity header and ignores client SentBy', async () => {
    const response = await request(app)
      .post('/api/m08/disasters/27/chat/messages')
      .set('X-Dev-User-Id', '8')
      .send({ message: 'Hello responders.', sentBy: 999 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(sentMessage);
    expect(mockSendDisasterChatMessage).toHaveBeenCalledWith('27', 8, 'Hello responders.');
  });

  it('requires the development identity header', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/disasters/27/chat/messages')
      .send({ message: 'Hello responders.' });

    expect(response.status).toBe(401);
    expect(mockSendDisasterChatMessage).not.toHaveBeenCalled();
  });

  it('does not accept the development identity header outside development mode', async () => {
    env.NODE_ENV = 'production';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(app)
      .post('/api/m08/disasters/27/chat/messages')
      .set('X-Dev-User-Id', '8')
      .send({ message: 'Hello responders.' });

    expect(response.status).toBe(401);
    expect(mockSendDisasterChatMessage).not.toHaveBeenCalled();
  });

  it('returns paginated chat history for a verified development user', async () => {
    const response = await request(app)
      .get('/api/m08/disasters/27/chat/messages')
      .set('X-Dev-User-Id', '8')
      .query({ limit: 10, cursor: 15 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      items: [sentMessage],
      pagination: { nextCursor: null, hasMore: false },
    });
    expect(mockReadDisasterChatHistory).toHaveBeenCalledWith('27', 8, {
      limit: '10',
      cursor: '15',
    });
  });
});
