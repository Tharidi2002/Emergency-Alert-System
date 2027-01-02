import { io, type Socket } from 'socket.io-client';
import { apiClient } from '../module07/services/api';
import { getAnnouncements, getNotifications } from './communicationApi';
import type {
  AnnouncementResponse,
  NotificationResponse,
  PaginatedResponse,
} from '../types/communication';

const POLL_INTERVAL_MS = 5000;

export interface CommunicationRealtimeOptions {
  accessToken: string;
  announcementCursor?: number | null;
  notificationCursor?: number | null;
  onAnnouncement: (announcement: AnnouncementResponse) => void;
  onAnnouncementDeactivated?: (announcementId: number) => void;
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
  let announcementCursor = options.announcementCursor ?? null;
  let notificationCursor = options.notificationCursor ?? null;
  let pollingInProgress = false;

  const pollFallback = async (afterReconnect = false): Promise<void> => {
    if ((!afterReconnect && socket.connected) || pollingInProgress) {
      return;
    }

    pollingInProgress = true;
    try {
      // Re-read from the last observed IDs after a reconnect so socket gaps are recovered.
      let announcementsHaveMore = true;
      let notificationsHaveMore = true;
      while (announcementsHaveMore || notificationsHaveMore) {
        const requestedAnnouncementCursor = announcementCursor;
        const requestedNotificationCursor = notificationCursor;
        const [announcementPage, notificationPage]: [
          PaginatedResponse<AnnouncementResponse> | null,
          PaginatedResponse<NotificationResponse> | null,
        ] = await Promise.all([
          announcementsHaveMore ? getAnnouncements(requestedAnnouncementCursor) : Promise.resolve(null),
          notificationsHaveMore ? getNotifications(requestedNotificationCursor) : Promise.resolve(null),
        ]);
        if (announcementPage) {
          announcementPage.items.forEach((announcement) => {
            announcementCursor = Math.max(announcementCursor ?? 0, announcement.anId);
            options.onAnnouncement(announcement);
          });
          announcementsHaveMore = announcementPage.pagination.hasMore;
          if (announcementsHaveMore) {
            const nextCursor = announcementPage.pagination.nextCursor;
            if (nextCursor === null || nextCursor <= (requestedAnnouncementCursor ?? 0)) {
              throw new Error('Announcement response has an invalid next cursor.');
            }
            announcementCursor = nextCursor;
          }
        }
        if (notificationPage) {
          notificationPage.items.forEach((notification) => {
            notificationCursor = Math.max(notificationCursor ?? 0, notification.nfId);
            options.onNotification(notification);
          });
          notificationsHaveMore = notificationPage.pagination.hasMore;
          if (notificationsHaveMore) {
            const nextCursor = notificationPage.pagination.nextCursor;
            if (nextCursor === null || nextCursor <= (requestedNotificationCursor ?? 0)) {
              throw new Error('Notification response has an invalid next cursor.');
            }
            notificationCursor = nextCursor;
          }
        }
      }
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
  const handleAnnouncementDeactivated = (payload: unknown): void => {
    if (typeof payload !== 'object' || payload === null || !('anId' in payload)) return;
    const announcementId = payload.anId;
    if (typeof announcementId !== 'number' || !Number.isSafeInteger(announcementId) || announcementId < 1) {
      return;
    }
    options.onAnnouncementDeactivated?.(announcementId);
  };
  const handleConnect = (): void => {
    void pollFallback(true);
  };
  const handleSocketError = (error: Error): void => {
    options.onError(error);
  };

  socket.on('announcement:new', handleAnnouncement);
  socket.on('announcement:deactivated', handleAnnouncementDeactivated);
  socket.on('notification:new', handleNotification);
  socket.on('connect', handleConnect);
  socket.on('connect_error', handleSocketError);
  const pollingTimer = setInterval(() => {
    void pollFallback();
  }, POLL_INTERVAL_MS);
  socket.connect();

  return () => {
    clearInterval(pollingTimer);
    socket.off('announcement:new', handleAnnouncement);
    socket.off('announcement:deactivated', handleAnnouncementDeactivated);
    socket.off('notification:new', handleNotification);
    socket.off('connect', handleConnect);
    socket.off('connect_error', handleSocketError);
    socket.disconnect();
  };
}
