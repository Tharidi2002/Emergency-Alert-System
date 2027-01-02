import { act } from '@testing-library/react-native';
import { io } from 'socket.io-client';
import {
  connectToDisasterChat,
  fetchChatHistoryPage,
  getSocketServerUrl,
} from '../../src/services/chatRealtime';
import { apiClient } from '../../src/module07/services/api';
import type { ChatMessageResponse, PaginatedResponse } from '../../src/types/communication';

jest.mock('socket.io-client', () => ({
  io: jest.fn(),
}));

jest.mock('../../src/module07/services/api', () => ({
  apiClient: {
    defaults: { baseURL: 'http://localhost:5000/api' },
    get: jest.fn(),
  },
}));

type Listener = (...args: never[]) => void;

class MockSocket {
  connected = false;
  listeners = new Map<string, Listener>();
  emittedEvents: Array<{ event: string; args: unknown[] }> = [];
  connect = jest.fn(() => {
    this.connected = true;
  });
  disconnect = jest.fn(() => {
    this.connected = false;
  });

  on(event: string, listener: Listener): this {
    this.listeners.set(event, listener);
    return this;
  }

  off(event: string, listener: Listener): this {
    if (this.listeners.get(event) === listener) {
      this.listeners.delete(event);
    }
    return this;
  }

  emit(event: string, ...args: unknown[]): this {
    this.emittedEvents.push({ event, args });
    return this;
  }

  trigger(event: string, ...args: unknown[]): void {
    this.listeners.get(event)?.(...(args as never[]));
  }
}

const mockIo = jest.mocked(io);
const mockApiGet = jest.mocked(apiClient.get);
let mockSocket: MockSocket;

const firstMessage: ChatMessageResponse = {
  dcId: 1,
  dciId: 10,
  sentBy: 7,
  sentAt: '2026-01-01T10:00:00.000Z',
  message: 'First message',
};

function historyPage(
  items: ChatMessageResponse[],
  nextCursor: number | null = null,
  hasMore = false,
): PaginatedResponse<ChatMessageResponse> {
  return { items, pagination: { nextCursor, hasMore } };
}

describe('M08 chat realtime client', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockSocket = new MockSocket();
    mockIo.mockReturnValue(mockSocket as never);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('derives the Socket.IO server URL from the API URL', () => {
    expect(getSocketServerUrl('https://dmeas.example/api/')).toBe('https://dmeas.example');
  });

  it('fetches history through the shared authenticated API client with a cursor', async () => {
    mockApiGet.mockResolvedValueOnce({ data: historyPage([firstMessage]) } as never);

    await expect(fetchChatHistoryPage(5, 1)).resolves.toEqual(historyPage([firstMessage]));
    expect(mockApiGet).toHaveBeenCalledWith(
      '/m08/disasters/5/chat/messages',
      expect.objectContaining({
        params: { limit: 20, cursor: 1 },
      }),
    );
  });

  it('joins the disaster room after connect and again after reconnect', () => {
    const stop = connectToDisasterChat({
      disasterId: 5,
      accessToken: 'test-access-token',
      onMessage: jest.fn(),
      onError: jest.fn(),
      fetchHistory: jest.fn().mockResolvedValue(historyPage([])),
    });

    expect(mockIo).toHaveBeenCalledWith(
      'http://localhost:5000',
      expect.objectContaining({
        autoConnect: false,
        reconnection: true,
        auth: { accessToken: 'test-access-token' },
      }),
    );
    expect(mockSocket.connect).toHaveBeenCalledTimes(1);

    act(() => {
      mockSocket.trigger('connect');
      mockSocket.trigger('disconnect');
      mockSocket.trigger('connect');
    });

    expect(mockSocket.emittedEvents.filter(({ event }) => event === 'chat:join')).toHaveLength(2);
    stop();
  });

  it('delivers each message ID once even if Socket.IO repeats an event', () => {
    const onMessage = jest.fn();
    const stop = connectToDisasterChat({
      disasterId: 5,
      accessToken: 'test-access-token',
      onMessage,
      onError: jest.fn(),
      fetchHistory: jest.fn().mockResolvedValue(historyPage([])),
    });

    act(() => {
      mockSocket.trigger('chat:new-message', firstMessage);
      mockSocket.trigger('chat:new-message', firstMessage);
    });

    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(onMessage).toHaveBeenCalledWith(firstMessage);
    stop();
  });

  it('polls HTTP history after disconnect, deduplicates results, and stops polling on cleanup', async () => {
    const onMessage = jest.fn();
    const fetchHistory = jest
      .fn()
      .mockResolvedValueOnce(historyPage([firstMessage]))
      .mockResolvedValueOnce(historyPage([firstMessage]));
    const stop = connectToDisasterChat({
      disasterId: 5,
      accessToken: 'test-access-token',
      onMessage,
      onError: jest.fn(),
      fetchHistory,
    });

    mockSocket.connected = false;
    await act(async () => {
      jest.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(fetchHistory).toHaveBeenCalledWith(null);
    expect(onMessage).toHaveBeenCalledTimes(1);

    stop();
    await act(async () => {
      jest.advanceTimersByTime(10000);
      await Promise.resolve();
    });
    expect(fetchHistory).toHaveBeenCalledTimes(1);
    expect(mockSocket.disconnect).toHaveBeenCalledTimes(1);
  });

  it('follows history cursors until the fallback reaches the last page', async () => {
    const secondMessage = { ...firstMessage, dcId: 2, message: 'Second message' };
    const fetchHistory = jest
      .fn()
      .mockResolvedValueOnce(historyPage([firstMessage], 1, true))
      .mockResolvedValueOnce(historyPage([secondMessage], null, false));
    const onMessage = jest.fn();
    const stop = connectToDisasterChat({
      disasterId: 5,
      accessToken: 'test-access-token',
      onMessage,
      onError: jest.fn(),
      fetchHistory,
    });

    mockSocket.connected = false;
    await act(async () => {
      jest.advanceTimersByTime(5000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchHistory.mock.calls).toEqual([[null], [1]]);
    expect(onMessage).toHaveBeenCalledTimes(2);
    stop();
  });

  it('reports a server refusal to join the disaster room', () => {
    const onError = jest.fn();
    const stop = connectToDisasterChat({
      disasterId: 5,
      accessToken: 'test-access-token',
      onMessage: jest.fn(),
      onError,
      fetchHistory: jest.fn().mockResolvedValue(historyPage([])),
    });

    act(() => {
      mockSocket.trigger('connect');
    });
    const latestJoinEvent = mockSocket.emittedEvents
      .filter(({ event }) => event === 'chat:join')
      .pop();
    const acknowledge = latestJoinEvent?.args[1] as (result: { ok: boolean }) => void;
    acknowledge({ ok: false });

    expect(onError).toHaveBeenCalledWith(new Error('Unable to join this disaster chat room.'));
    stop();
  });
});
