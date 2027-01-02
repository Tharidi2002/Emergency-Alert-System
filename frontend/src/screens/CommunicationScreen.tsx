import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  createAnnouncement,
  createNotification,
  deactivateAnnouncement,
  getAnnouncements,
  getChatHistory,
  getChatRoom,
  getNotifications,
  markAnnouncementRead,
  sendChatMessage,
} from '../services/communicationApi';
import { connectToDisasterChat } from '../services/chatRealtime';
import { connectToCommunicationRealtime } from '../services/communicationRealtime';
import { setupEmergencyPushNotifications } from '../services/communicationPush';
import { getStoredSession } from '../module07/services/api';
import type {
  AnnouncementResponse,
  ChatMessageResponse,
  NotificationResponse,
  NotificationAudience,
  NotificationEvent,
} from '../types/communication';

type Tab = 'chat' | 'announcements' | 'notifications' | 'device';
type LoadState = 'loading' | 'loaded' | 'error';

const NOTIFICATION_EVENTS: NotificationEvent[] = [
  'Disaster_Alert',
  'Incident_Alert',
  'Safe_Route_Update',
  'Route_Update',
  'Nearby_Location_Update',
  'Announcement',
  'Team_Assignment',
  'Chat_Message',
];
const NOTIFICATION_AUDIENCES: NotificationAudience[] = [
  'Administrator',
  'Civilian',
  'Government_Officer',
  'Emergency_Team',
  'All',
];

function mergeById<T>(
  current: T[],
  additions: T[],
  getId: (item: T) => number,
): T[] {
  const merged = new Map<number, T>();
  [...current, ...additions].forEach((item) => merged.set(getId(item), item));
  return [...merged.values()].sort((left, right) => getId(left) - getId(right));
}

function isNotFoundResponse(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const response = Reflect.get(error, 'response');
  return typeof response === 'object' && response !== null && Reflect.get(response, 'status') === 404;
}

export function CommunicationScreen(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('chat');
  const [disasterId, setDisasterId] = useState('1');
  const [message, setMessage] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessageResponse[]>([]);
  const [chatState, setChatState] = useState<LoadState>('loading');
  const [chatSending, setChatSending] = useState(false);
  const [chatRealtimeWarning, setChatRealtimeWarning] = useState<string | null>(null);
  const [chatPagination, setChatPagination] = useState({ nextCursor: null as number | null, hasMore: false });
  const [chatMoreLoading, setChatMoreLoading] = useState(false);
  const [announcements, setAnnouncements] = useState<AnnouncementResponse[]>([]);
  const [announcementState, setAnnouncementState] = useState<LoadState>('loading');
  const [announcementPagination, setAnnouncementPagination] = useState({ nextCursor: null as number | null, hasMore: false });
  const [announcementMoreLoading, setAnnouncementMoreLoading] = useState(false);
  const [readAnnouncementIds, setReadAnnouncementIds] = useState<Set<number>>(() => new Set());
  const [announcementReadError, setAnnouncementReadError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [notificationState, setNotificationState] = useState<LoadState>('loading');
  const [notificationPagination, setNotificationPagination] = useState({ nextCursor: null as number | null, hasMore: false });
  const [notificationMoreLoading, setNotificationMoreLoading] = useState(false);
  const [isAdministrator, setIsAdministrator] = useState(false);
  const [userRole, setUserRole] = useState<NotificationAudience | null>(null);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [announcementAdminError, setAnnouncementAdminError] = useState<string | null>(null);
  const [announcementAdminLoading, setAnnouncementAdminLoading] = useState(false);
  const [announcementRealtimeWarning, setAnnouncementRealtimeWarning] = useState<string | null>(null);
  const [deviceSetupMessage, setDeviceSetupMessage] = useState<string | null>(null);
  const [deviceSetupError, setDeviceSetupError] = useState<string | null>(null);
  const [deviceSetupLoading, setDeviceSetupLoading] = useState(false);
  const [chatMoreError, setChatMoreError] = useState<string | null>(null);
  const [announcementMoreError, setAnnouncementMoreError] = useState<string | null>(null);
  const [notificationMoreError, setNotificationMoreError] = useState<string | null>(null);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [notificationEvent, setNotificationEvent] = useState<NotificationEvent>('Announcement');
  const [notificationAudiences, setNotificationAudiences] = useState<NotificationAudience[]>([]);
  const [notificationAdminError, setNotificationAdminError] = useState<string | null>(null);
  const [notificationAdminLoading, setNotificationAdminLoading] = useState(false);
  const [notificationRealtimeWarning, setNotificationRealtimeWarning] = useState<string | null>(null);
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const chatRealtimeStop = useRef<(() => void) | null>(null);

  const loadAnnouncements = useCallback(async (): Promise<void> => {
    setAnnouncementState('loading');
    try {
      const page = await getAnnouncements();
      setAnnouncements(page.items);
      setAnnouncementPagination(page.pagination);
      setAnnouncementState('loaded');
    } catch {
      setAnnouncementState('error');
    }
  }, []);

  const loadNotifications = useCallback(async (): Promise<void> => {
    setNotificationState('loading');
    try {
      const page = await getNotifications();
      setNotifications(page.items);
      setNotificationPagination(page.pagination);
      setNotificationState('loaded');
    } catch {
      setNotificationState('error');
    }
  }, []);

  const startChatRealtime = useCallback((
    parsedDisasterId: number,
    accessToken: string,
    messages: ChatMessageResponse[],
  ): void => {
    chatRealtimeStop.current?.();
    chatRealtimeStop.current = connectToDisasterChat({
      disasterId: parsedDisasterId,
      accessToken,
      initialCursor: messages[messages.length - 1]?.dcId ?? null,
      initialMessageIds: messages.map((item) => item.dcId),
      onMessage: (incoming) =>
        setChatMessages((current) => mergeById(current, [incoming], (item) => item.dcId)),
      onError: () => setChatRealtimeWarning('Live chat is unavailable; refresh or retry later.'),
    });
  }, []);

  useEffect(() => {
    let active = true;
    let stopRealtime: (() => void) | undefined;
    void (async () => {
      try {
        const session = await getStoredSession();
        if (!active) return;
        if (!session) throw new Error('Authentication is required.');
        const [announcementResult, notificationResult] = await Promise.allSettled([
          getAnnouncements(),
          getNotifications(),
        ]);
        if (!active) return;
        let announcementCursor: number | null = null;
        let notificationCursor: number | null = null;
        if (announcementResult.status === 'fulfilled') {
          setAnnouncements(announcementResult.value.items);
          setAnnouncementPagination(announcementResult.value.pagination);
          setAnnouncementState('loaded');
          announcementCursor = announcementResult.value.items[
            announcementResult.value.items.length - 1
          ]?.anId ?? null;
        } else {
          setAnnouncementState('error');
        }
        if (notificationResult.status === 'fulfilled') {
          setNotifications(notificationResult.value.items);
          setNotificationPagination(notificationResult.value.pagination);
          setNotificationState('loaded');
          notificationCursor = notificationResult.value.items[
            notificationResult.value.items.length - 1
          ]?.nfId ?? null;
        } else {
          setNotificationState('error');
        }
        setIsAdministrator(session.user.role === 'Administrator');
        setUserRole(session.user.role);
        stopRealtime = connectToCommunicationRealtime({
          accessToken: session.accessToken,
          announcementCursor,
          notificationCursor,
          onAnnouncement: (announcement) =>
            setAnnouncements((current) => mergeById(current, [announcement], (item) => item.anId)),
          onAnnouncementDeactivated: (announcementId) =>
            setAnnouncements((current) => current.filter((item) => item.anId !== announcementId)),
          onNotification: (notification) =>
            setNotifications((current) => mergeById(current, [notification], (item) => item.nfId)),
          onError: () => {
            setRealtimeError('Live updates are unavailable; HTTP catch-up will retry.');
          },
        });
      } catch {
        if (!active) return;
        setAnnouncementState('error');
        setNotificationState('error');
      }
    })();
    return () => {
      active = false;
      stopRealtime?.();
    };
  }, []);

  useEffect(() => {
    const parsedDisasterId = Number(disasterId);
    if (!Number.isSafeInteger(parsedDisasterId) || parsedDisasterId < 1) {
      setChatMessages([]);
      setChatPagination({ nextCursor: null, hasMore: false });
      setChatState('error');
      return;
    }

    setChatState('loading');
    let active = true;
    void (async () => {
      try {
        await getChatRoom(parsedDisasterId);
        const history = await getChatHistory(parsedDisasterId);
        if (!active) return;
        setChatMessages(history.items);
        setChatPagination(history.pagination);
        setChatState('loaded');
        const session = await getStoredSession();
        if (!session) throw new Error('Authentication is required.');
        if (active) startChatRealtime(parsedDisasterId, session.accessToken, history.items);
      } catch (error) {
        if (!active) return;
        if (isNotFoundResponse(error)) {
          setChatMessages([]);
          setChatPagination({ nextCursor: null, hasMore: false });
          setChatState('loaded');
          return;
        }
        setChatMessages([]);
        setChatState('error');
      }
    })();

    return () => {
      active = false;
      chatRealtimeStop.current?.();
      chatRealtimeStop.current = null;
    };
  }, [disasterId, startChatRealtime]);

  const loadMoreChat = async (): Promise<void> => {
    if (!chatPagination.hasMore || chatPagination.nextCursor === null || chatMoreLoading) return;
    setChatMoreLoading(true);
    setChatMoreError(null);
    try {
      const page = await getChatHistory(Number(disasterId), chatPagination.nextCursor);
      setChatMessages((current) => mergeById(current, page.items, (item) => item.dcId));
      setChatPagination(page.pagination);
    } catch {
      setChatMoreError('Unable to load more chat messages. Try again.');
    } finally {
      setChatMoreLoading(false);
    }
  };

  const loadMoreAnnouncements = async (): Promise<void> => {
    if (!announcementPagination.hasMore || announcementPagination.nextCursor === null || announcementMoreLoading) return;
    setAnnouncementMoreLoading(true);
    setAnnouncementMoreError(null);
    try {
      const page = await getAnnouncements(announcementPagination.nextCursor);
      setAnnouncements((current) => mergeById(current, page.items, (item) => item.anId));
      setAnnouncementPagination(page.pagination);
    } catch {
      setAnnouncementMoreError('Unable to load more announcements. Try again.');
    } finally {
      setAnnouncementMoreLoading(false);
    }
  };

  const refreshAnnouncements = async (): Promise<void> => {
    setAnnouncementMoreError(null);
    try {
      const page = await getAnnouncements();
      setAnnouncements(page.items);
      setAnnouncementPagination(page.pagination);
      setAnnouncementState('loaded');
    } catch {
      setAnnouncementMoreError('Unable to refresh announcements. Try again.');
    }
  };

  const loadMoreNotifications = async (): Promise<void> => {
    if (!notificationPagination.hasMore || notificationPagination.nextCursor === null || notificationMoreLoading) return;
    setNotificationMoreLoading(true);
    setNotificationMoreError(null);
    try {
      const page = await getNotifications(notificationPagination.nextCursor);
      setNotifications((current) => mergeById(current, page.items, (item) => item.nfId));
      setNotificationPagination(page.pagination);
    } catch {
      setNotificationMoreError('Unable to load more notifications. Try again.');
    } finally {
      setNotificationMoreLoading(false);
    }
  };

  const sendMessage = async (): Promise<void> => {
    const parsedDisasterId = Number(disasterId);
    if (
      chatSending ||
      !Number.isSafeInteger(parsedDisasterId) ||
      parsedDisasterId < 1 ||
      message.trim() === ''
    ) {
      return;
    }
    setChatSending(true);
    try {
      const result = await sendChatMessage(parsedDisasterId, {
        message,
      });
      const sent = result.resource;
      const updatedMessages = mergeById(chatMessages, [sent], (item) => item.dcId);
      setChatMessages((current) => mergeById(current, [sent], (item) => item.dcId));
      setMessage('');
      setChatRealtimeWarning(
        result.realtimePublishFailed
          ? 'Message saved, but live delivery failed; refresh to catch up.'
          : null,
      );
      if (!chatRealtimeStop.current) {
        try {
          const session = await getStoredSession();
          if (session) {
            startChatRealtime(parsedDisasterId, session.accessToken, updatedMessages);
          } else {
            setChatRealtimeWarning('Message saved; sign in again to restore live chat.');
          }
        } catch {
          setChatRealtimeWarning('Message saved, but live chat could not reconnect.');
        }
      }
      setChatState('loaded');
    } catch {
      setChatState('error');
    } finally {
      setChatSending(false);
    }
  };

  const readAnnouncement = async (announcementId: number): Promise<void> => {
    setAnnouncementReadError(null);
    try {
      await markAnnouncementRead(announcementId);
      setReadAnnouncementIds((current) => new Set(current).add(announcementId));
    } catch {
      setAnnouncementReadError('Unable to mark this announcement as read.');
    }
  };

  const submitAnnouncement = async (): Promise<void> => {
    if (!isAdministrator || announcementMessage.trim() === '') return;
    setAnnouncementAdminLoading(true);
    setAnnouncementAdminError(null);
    try {
      const result = await createAnnouncement({
        title: announcementTitle.trim() || null,
        message: announcementMessage.trim(),
      });
      const created = result.resource;
      setAnnouncements((current) => mergeById(current, [created], (item) => item.anId));
      setAnnouncementRealtimeWarning(
        result.realtimePublishFailed
          ? 'Announcement saved, but live delivery failed; refresh to catch up.'
          : null,
      );
      setAnnouncementTitle('');
      setAnnouncementMessage('');
    } catch {
      setAnnouncementAdminError('Unable to create the announcement.');
    } finally {
      setAnnouncementAdminLoading(false);
    }
  };

  const deactivate = async (announcementId: number): Promise<void> => {
    if (!isAdministrator) return;
    setAnnouncementAdminLoading(true);
    setAnnouncementAdminError(null);
    try {
      const publishFailed = await deactivateAnnouncement(announcementId);
      setAnnouncements((current) => current.filter((item) => item.anId !== announcementId));
      setAnnouncementRealtimeWarning(
        publishFailed
          ? 'Announcement deactivated, but live delivery failed; refresh to catch up.'
          : null,
      );
    } catch {
      setAnnouncementAdminError('Unable to deactivate the announcement.');
    } finally {
      setAnnouncementAdminLoading(false);
    }
  };

  const toggleNotificationAudience = (audience: NotificationAudience): void => {
    setNotificationAudiences((current) => {
      if (audience === 'All') return current.includes('All') ? [] : ['All'];
      const selectedRoles = current.filter((item) => item !== 'All');
      return selectedRoles.includes(audience)
        ? selectedRoles.filter((item) => item !== audience)
        : [...selectedRoles, audience];
    });
  };

  const submitNotification = async (): Promise<void> => {
    if (!isAdministrator || notificationMessage.trim() === '' || notificationAudiences.length === 0) return;
    setNotificationAdminLoading(true);
    setNotificationAdminError(null);
    try {
      const result = await createNotification({
        message: notificationMessage.trim(),
        event: notificationEvent,
        audiences: notificationAudiences,
      });
      const created = result.resource;
      setNotificationRealtimeWarning(
        result.realtimePublishFailed
          ? 'Notification saved, but live delivery failed; refresh to catch up.'
          : null,
      );
      if (created.audiences.includes('All') || (userRole !== null && created.audiences.includes(userRole))) {
        setNotifications((current) => mergeById(current, [created], (item) => item.nfId));
      }
      setNotificationMessage('');
      setNotificationAudiences([]);
    } catch {
      setNotificationAdminError('Unable to create the notification.');
    } finally {
      setNotificationAdminLoading(false);
    }
  };

  const enableEmergencyPush = async (): Promise<void> => {
    setDeviceSetupLoading(true);
    setDeviceSetupError(null);
    setDeviceSetupMessage(null);
    try {
      await setupEmergencyPushNotifications();
      setDeviceSetupMessage(
        'The app requested emergency push setup. Check your device permission; in-app updates remain available.',
      );
    } catch {
      setDeviceSetupError('Unable to set up push notifications. In-app updates remain available.');
    } finally {
      setDeviceSetupLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Communication & Collaboration</Text>
      <View style={styles.tabs}>
        {(['chat', 'announcements', 'notifications', 'device'] as Tab[]).map((item) => (
          <Pressable
            accessibilityRole="button"
            key={item}
            onPress={() => setTab(item)}
            style={[styles.tab, tab === item && styles.activeTab]}
          >
            <Text style={styles.tabText}>{item[0].toUpperCase() + item.slice(1)}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'chat' ? (
        <View style={styles.panel}>
          <TextInput
            accessibilityLabel="Disaster ID"
            keyboardType="number-pad"
            onChangeText={setDisasterId}
            style={styles.input}
            value={disasterId}
          />
          {chatRealtimeWarning ? (
            <Text accessibilityRole="alert" style={styles.meta}>{chatRealtimeWarning}</Text>
          ) : null}
          {chatState === 'loading' ? (
            <ActivityIndicator accessibilityLabel="Loading chat" />
          ) : chatState === 'error' ? (
            <Text accessibilityRole="alert" style={styles.error}>
              Chat unavailable. Check the disaster ID and connection.
            </Text>
          ) : chatMessages.length === 0 ? (
            <Text style={styles.muted}>No messages yet.</Text>
          ) : (
            <ScrollView style={styles.list}>
              {chatMessages.map((item) => (
                <View key={item.dcId} style={styles.card}>
                  <Text style={styles.message}>{item.message}</Text>
                  <Text style={styles.meta}>User {item.sentBy}</Text>
                </View>
              ))}
            </ScrollView>
          )}
          {chatMoreError ? <Text accessibilityRole="alert" style={styles.error}>{chatMoreError}</Text> : null}
          {chatPagination.hasMore ? (
            <Pressable
              accessibilityRole="button"
              disabled={chatMoreLoading}
              onPress={() => void loadMoreChat()}
              style={styles.secondaryButton}
            >
              <Text style={styles.buttonText}>{chatMoreLoading ? 'Loading...' : 'Load more messages'}</Text>
            </Pressable>
          ) : null}
          <TextInput
            accessibilityLabel="Chat message"
            onChangeText={setMessage}
            placeholder="Type a message"
            style={styles.input}
            value={message}
          />
          <Pressable
            accessibilityRole="button"
            disabled={chatSending}
            onPress={() => void sendMessage()}
            style={styles.button}
          >
            <Text style={styles.buttonText}>{chatSending ? 'Sending...' : 'Send'}</Text>
          </Pressable>
        </View>
      ) : null}

      {tab === 'announcements' ? (
        <View style={styles.panel}>
          {realtimeError ? <Text style={styles.meta}>{realtimeError}</Text> : null}
          {announcementRealtimeWarning ? (
            <Text accessibilityRole="alert" style={styles.meta}>{announcementRealtimeWarning}</Text>
          ) : null}
          {isAdministrator ? (
            <View style={styles.card}>
              <TextInput
                accessibilityLabel="Announcement title"
                onChangeText={setAnnouncementTitle}
                placeholder="Title (optional)"
                style={styles.input}
                value={announcementTitle}
              />
              <TextInput
                accessibilityLabel="Announcement message"
                multiline
                onChangeText={setAnnouncementMessage}
                placeholder="Announcement message"
                style={styles.input}
                value={announcementMessage}
              />
              <Pressable
                accessibilityRole="button"
                disabled={announcementAdminLoading || announcementMessage.trim() === ''}
                onPress={() => void submitAnnouncement()}
                style={styles.button}
              >
                <Text style={styles.buttonText}>
                  {announcementAdminLoading ? 'Saving...' : 'Publish announcement'}
                </Text>
              </Pressable>
            </View>
          ) : null}
          {announcementAdminError ? (
            <Text accessibilityRole="alert" style={styles.error}>{announcementAdminError}</Text>
          ) : null}
          {announcementReadError ? (
            <Text accessibilityRole="alert" style={styles.error}>{announcementReadError}</Text>
          ) : null}
          {announcementState === 'loaded' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void refreshAnnouncements()}
              style={styles.secondaryButton}
            >
              <Text style={styles.buttonText}>Refresh announcements</Text>
            </Pressable>
          ) : null}
          {announcementState === 'loading' ? (
            <ActivityIndicator accessibilityLabel="Loading announcements" />
          ) : announcementState === 'error' ? (
            <View>
              <Text accessibilityRole="alert" style={styles.error}>
                Announcements unavailable or offline.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => void loadAnnouncements()} style={styles.button}>
                <Text style={styles.buttonText}>Retry</Text>
              </Pressable>
            </View>
          ) : announcements.length === 0 ? (
            <Text style={styles.muted}>No announcements.</Text>
          ) : (
            <ScrollView style={styles.list}>
              {announcements.map((item) => (
                <View key={item.anId} style={styles.card}>
                  <Text style={styles.message}>{item.title || 'Announcement'}</Text>
                  <Text>{item.message}</Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={readAnnouncementIds.has(item.anId)}
                    onPress={() => void readAnnouncement(item.anId)}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.buttonText}>
                      {readAnnouncementIds.has(item.anId) ? 'Marked as read' : 'Mark read'}
                    </Text>
                  </Pressable>
                  {isAdministrator ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={announcementAdminLoading}
                      onPress={() => void deactivate(item.anId)}
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.buttonText}>Deactivate</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          )}
          {announcementMoreError ? (
            <Text accessibilityRole="alert" style={styles.error}>{announcementMoreError}</Text>
          ) : null}
          {announcementPagination.hasMore ? (
            <Pressable
              accessibilityRole="button"
              disabled={announcementMoreLoading}
              onPress={() => void loadMoreAnnouncements()}
              style={styles.secondaryButton}
            >
              <Text style={styles.buttonText}>
                {announcementMoreLoading ? 'Loading...' : 'Load more announcements'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {tab === 'notifications' ? (
        <View style={styles.panel}>
          {realtimeError ? <Text style={styles.meta}>{realtimeError}</Text> : null}
          {notificationRealtimeWarning ? (
            <Text accessibilityRole="alert" style={styles.meta}>{notificationRealtimeWarning}</Text>
          ) : null}
          {isAdministrator ? (
            <View style={styles.card}>
              <TextInput
                accessibilityLabel="Notification message"
                multiline
                onChangeText={setNotificationMessage}
                placeholder="Notification message"
                style={styles.input}
                value={notificationMessage}
              />
              <Text style={styles.meta}>Event type</Text>
              <View style={styles.tabs}>
                {NOTIFICATION_EVENTS.map((event) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: notificationEvent === event }}
                    key={event}
                    onPress={() => setNotificationEvent(event)}
                    style={[styles.tab, notificationEvent === event && styles.activeTab]}
                  >
                    <Text style={styles.tabText}>{event.replaceAll('_', ' ')}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.meta}>Audience</Text>
              <View style={styles.tabs}>
                {NOTIFICATION_AUDIENCES.map((audience) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: notificationAudiences.includes(audience) }}
                    key={audience}
                    onPress={() => toggleNotificationAudience(audience)}
                    style={[
                      styles.tab,
                      notificationAudiences.includes(audience) && styles.activeTab,
                    ]}
                  >
                    <Text style={styles.tabText}>{audience.replaceAll('_', ' ')}</Text>
                  </Pressable>
                ))}
              </View>
              {notificationAdminError ? (
                <Text accessibilityRole="alert" style={styles.error}>{notificationAdminError}</Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={
                  notificationAdminLoading ||
                  notificationMessage.trim() === '' ||
                  notificationAudiences.length === 0
                }
                onPress={() => void submitNotification()}
                style={styles.button}
              >
                <Text style={styles.buttonText}>
                  {notificationAdminLoading ? 'Saving...' : 'Create notification'}
                </Text>
              </Pressable>
            </View>
          ) : null}
          {notificationState === 'loading' ? (
            <ActivityIndicator accessibilityLabel="Loading notifications" />
          ) : notificationState === 'error' ? (
            <View>
              <Text accessibilityRole="alert" style={styles.error}>
                Notifications unavailable or offline.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => void loadNotifications()} style={styles.button}>
                <Text style={styles.buttonText}>Retry</Text>
              </Pressable>
            </View>
          ) : notifications.length === 0 ? (
            <Text style={styles.muted}>No notifications.</Text>
          ) : (
            <ScrollView style={styles.list}>
              {notifications.map((item) => (
                <View key={item.nfId} style={styles.card}>
                  <Text style={styles.message}>{item.message}</Text>
                  <Text style={styles.meta}>Read/delivery: not tracked</Text>
                </View>
              ))}
            </ScrollView>
          )}
          {notificationMoreError ? (
            <Text accessibilityRole="alert" style={styles.error}>{notificationMoreError}</Text>
          ) : null}
          {notificationPagination.hasMore ? (
            <Pressable
              accessibilityRole="button"
              disabled={notificationMoreLoading}
              onPress={() => void loadMoreNotifications()}
              style={styles.secondaryButton}
            >
              <Text style={styles.buttonText}>
                {notificationMoreLoading ? 'Loading...' : 'Load more notifications'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {tab === 'device' ? (
        <View style={styles.panel}>
          <Text style={styles.muted}>
            Push is used by the existing emergency-alert flow. M08 chat and announcements use in-app updates.
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={deviceSetupLoading}
            onPress={() => void enableEmergencyPush()}
            style={styles.button}
          >
            <Text style={styles.buttonText}>
              {deviceSetupLoading ? 'Setting up...' : 'Enable emergency push notifications'}
            </Text>
          </Pressable>
          {deviceSetupError ? (
            <Text accessibilityRole="alert" style={styles.error}>{deviceSetupError}</Text>
          ) : null}
          {deviceSetupMessage ? <Text style={styles.meta}>{deviceSetupMessage}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f7f8fa' },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 12 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  tab: { backgroundColor: '#e6e8ec', borderRadius: 6, marginRight: 6, marginBottom: 6, padding: 8 },
  activeTab: { backgroundColor: '#2457a6' },
  tabText: { color: '#111827', fontWeight: '600' },
  panel: { flex: 1 },
  list: { flex: 1, marginVertical: 8 },
  card: { backgroundColor: '#ffffff', borderRadius: 8, marginBottom: 8, padding: 12 },
  message: { fontWeight: '700', marginBottom: 4 },
  meta: { color: '#5f6670', marginTop: 6 },
  muted: { color: '#5f6670', padding: 12 },
  error: { color: '#b42318', marginVertical: 8 },
  input: { backgroundColor: '#ffffff', borderColor: '#cbd2da', borderRadius: 6, borderWidth: 1, marginVertical: 6, padding: 10 },
  button: { alignItems: 'center', backgroundColor: '#2457a6', borderRadius: 6, marginTop: 6, padding: 10 },
  secondaryButton: { alignSelf: 'flex-start', backgroundColor: '#3c6eaa', borderRadius: 6, marginTop: 8, paddingHorizontal: 10, paddingVertical: 6 },
  buttonText: { color: '#ffffff', fontWeight: '700' },
});
