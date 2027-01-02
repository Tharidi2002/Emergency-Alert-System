import { io, type Socket } from 'socket.io-client';
import { apiClient } from '../module07/services/api';
import type { ChatMessageResponse, PaginatedResponse } from '../types/communication';

const HISTORY_POLL_INTERVAL_MS = 5000;

export interface ChatRealtimeOptions {
  disasterId: number;
  accessToken: string;
  initialCursor?: number | null;
  initialMessageIds?: number[];
  onMessage: (message: ChatMessageResponse) => void;
  onError: (error: Error) => void;
  fetchHistory?: (cursor: number | null) => Promise<PaginatedResponse<ChatMessageResponse>>;
}

export function getSocketServerUrl(apiBaseUrl = apiClient.defaults.baseURL): string {
  if (!apiBaseUrl) {
    throw new Error('The API base URL must be configured before opening chat realtime.');
  }
  return apiBaseUrl.replace(/\/api\/?$/, '').replace(/\/$/, '');
}

export async function fetchChatHistoryPage(
  disasterId: number,
  cursor: number | null,
): Promise<PaginatedResponse<ChatMessageResponse>> {
  const response = await apiClient.get<PaginatedResponse<ChatMessageResponse>>(
    `/m08/disasters/${disasterId}/chat/messages`,
    {
      params: { limit: 20, ...(cursor === null ? {} : { cursor }) },
    },
  );
  return response.data;
}

// HTTP remains the write path; Socket.IO only delivers new messages to subscribers.
export function connectToDisasterChat(options: ChatRealtimeOptions): () => void {
  const {
    disasterId,
    onMessage,
    onError,
    fetchHistory = (cursor) => fetchChatHistoryPage(disasterId, cursor),
  } = options;
  const socket: Socket = io(getSocketServerUrl(), {
    autoConnect: false,
    reconnection: true,
    auth: { accessToken: options.accessToken },
  });
  const seenMessageIds = new Set<number>();
  options.initialMessageIds?.forEach((messageId) => seenMessageIds.add(messageId));
  let latestMessageId = options.initialCursor ?? 0;
  let historyCursor = latestMessageId;
  let pollingInProgress = false;

  const deliverOnce = (message: ChatMessageResponse): void => {
    if (seenMessageIds.has(message.dcId)) {
      return;
    }

    seenMessageIds.add(message.dcId);
    latestMessageId = Math.max(latestMessageId, message.dcId);
    onMessage(message);
  };

  const handleConnect = (): void => {
    // Socket.IO reconnects automatically; rejoin the authorized room after every connection.
    socket.emit('chat:join', { diId: disasterId }, (result: { ok: boolean }) => {
      if (!result.ok) {
        onError(new Error('Unable to join this disaster chat room.'));
        return;
      }
      void pollHistory(true);
    });
  };

  const handleIncomingMessage = (message: ChatMessageResponse): void => {
    deliverOnce(message);
  };

  const handleSocketError = (error: Error): void => {
    onError(error);
  };

  const pollHistory = async (afterReconnect = false): Promise<void> => {
    if ((!afterReconnect && socket.connected) || pollingInProgress) {
      return;
    }

    pollingInProgress = true;
    try {
      let cursor: number | null = historyCursor > 0 ? historyCursor : null;
      let hasMore = true;

      while (hasMore) {
        const page = await fetchHistory(cursor);
        page.items.forEach(deliverOnce);
        if (page.items.length > 0) {
          historyCursor = Math.max(historyCursor, page.items[page.items.length - 1].dcId);
        }
        hasMore = page.pagination.hasMore;

        const nextCursor = page.pagination.nextCursor;
        if (hasMore && (nextCursor === null || (cursor !== null && nextCursor <= cursor))) {
          throw new Error('Chat history response has an invalid next cursor.');
        }
        if (nextCursor !== null) historyCursor = Math.max(historyCursor, nextCursor);
        cursor = nextCursor ?? (historyCursor || null);
      }
    } catch (error) {
      onError(error instanceof Error ? error : new Error('Chat history polling failed.'));
    } finally {
      pollingInProgress = false;
    }
  };

  socket.on('connect', handleConnect);
  socket.on('chat:new-message', handleIncomingMessage);
  socket.on('connect_error', handleSocketError);
  const pollingTimer = setInterval(() => {
    void pollHistory();
  }, HISTORY_POLL_INTERVAL_MS);
  socket.connect();

  return () => {
    clearInterval(pollingTimer);
    socket.emit('chat:leave', { diId: disasterId });
    socket.off('connect', handleConnect);
    socket.off('chat:new-message', handleIncomingMessage);
    socket.off('connect_error', handleSocketError);
    socket.disconnect();
  };
}
