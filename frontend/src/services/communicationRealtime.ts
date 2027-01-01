import { io, type Socket } from 'socket.io-client';
import { apiClient } from '../module07/services/api';
import { getAnnouncements, getNotifications } from './communicationApi';
import type {
  AnnouncementResponse,
  NotificationResponse,
} from '../types/communication';

const POLL_INTERVAL_MS = 5000;

export interface CommunicationRealtimeOptions {
  accessToken: string;
  onAnnouncement: (announcement: AnnouncementResponse) => void;
  onNotification: (notification: NotificationResponse) => void;
  onError: (error: Error) => void;
}

export function getCommunicationSocketUrl(apiBaseUrl = apiClient.defaults.baseURL): string {
  if (!apiBaseUrl) {
    throw new Error('The API base URL must be configured before opening realtime.');
  }
  return apiBaseUrl.replace(/\/api\/?$/, '').replace(/\/$/, '');
}

export function connectToCommunicationRealtime(
  options: CommunicationRealtimeOptions,
): () => void {
  const socket: Socket = io(getCommunicationSocketUrl(), {
    autoConnect: false,
    reconnection: true,
    auth: { accessToken: options.accessToken },
  });
  let pollingInProgress = false;

  const pollFallback = async (): Promise<void> => {
    if (socket.connected || pollingInProgress) {
      return;
    }

    pollingInProgress = true;
    try {
      // HTTP listing remains the source-of-truth fallback while the Socket is disconnected.
      const [announcementPage, notificationPage] = await Promise.all([
        getAnnouncements(),
        getNotifications(),
      ]);
      announcementPage.items.forEach(options.onAnnouncement);
      notificationPage.items.forEach(options.onNotification);
    } catch (error) {
      options.onError(error instanceof Error ? error : new Error('Polling failed.'));
    } finally {
      pollingInProgress = false;
    }
  };

  const handleAnnouncement = (announcement: AnnouncementResponse): void => {
    options.onAnnouncement(announcement);
  };
  const handleNotification = (notification: NotificationResponse): void => {
    options.onNotification(notification);
  };
  const handleSocketError = (error: Error): void => {
    options.onError(error);
  };

  socket.on('announcement:new', handleAnnouncement);
  socket.on('notification:new', handleNotification);
  socket.on('connect_error', handleSocketError);
  const pollingTimer = setInterval(() => {
    void pollFallback();
  }, POLL_INTERVAL_MS);
  socket.connect();

  return () => {
    clearInterval(pollingTimer);
    socket.off('announcement:new', handleAnnouncement);
    socket.off('notification:new', handleNotification);
    socket.off('connect_error', handleSocketError);
    socket.disconnect();
  };
}
