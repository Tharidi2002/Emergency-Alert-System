import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useDeviceRegistration } from '../hooks/useDeviceRegistration';
import {
  getAnnouncements,
  getChatHistory,
  getChatRoom,
  getNotifications,
  markAnnouncementRead,
  sendChatMessage,
} from '../services/communicationApi';
import { connectToDisasterChat } from '../services/chatRealtime';
import { connectToCommunicationRealtime } from '../services/communicationRealtime';
import { getStoredAccessToken } from '../module07/services/api';
import type {
  AnnouncementResponse,
  ChatMessageResponse,
  DevicePlatform,
  NotificationResponse,
} from '../types/communication';

type Tab = 'chat' | 'announcements' | 'notifications' | 'device';
type LoadState = 'loading' | 'loaded' | 'error';

export function CommunicationScreen(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('chat');
  const [disasterId, setDisasterId] = useState('1');
  const [message, setMessage] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessageResponse[]>([]);
  const [chatState, setChatState] = useState<LoadState>('loading');
  const [announcements, setAnnouncements] = useState<AnnouncementResponse[]>([]);
  const [announcementState, setAnnouncementState] = useState<LoadState>('loading');
  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [notificationState, setNotificationState] = useState<LoadState>('loading');
  const [deviceToken, setDeviceToken] = useState('');
  const [platform] = useState<DevicePlatform>(
    Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web',
  );
  const device = useDeviceRegistration();

  const loadAnnouncements = useCallback(async (): Promise<void> => {
    setAnnouncementState('loading');
    try {
      const page = await getAnnouncements();
      setAnnouncements(page.items);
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
      setNotificationState('loaded');
    } catch {
      setNotificationState('error');
    }
  }, []);

  useEffect(() => {
    void loadAnnouncements();
    void loadNotifications();

    let active = true;
    let stopRealtime: (() => void) | undefined;
    void getStoredAccessToken().then((accessToken) => {
      if (!active || !accessToken) return;
      stopRealtime = connectToCommunicationRealtime({
        accessToken,
        onAnnouncement: (announcement) =>
          setAnnouncements((current) =>
            current.some((item) => item.anId === announcement.anId)
              ? current
              : [announcement, ...current],
          ),
        onNotification: (notification) =>
          setNotifications((current) =>
            current.some((item) => item.nfId === notification.nfId)
              ? current
              : [notification, ...current],
          ),
        onError: () => {
          // HTTP polling remains the retryable source of truth when Socket.IO is unavailable.
        },
      });
    }).catch(() => {
      if (!active) return;
      setAnnouncementState('error');
      setNotificationState('error');
    });
    return () => {
      active = false;
      stopRealtime?.();
    };
  }, [loadAnnouncements, loadNotifications]);

  useEffect(() => {
    const parsedDisasterId = Number(disasterId);
    if (!Number.isSafeInteger(parsedDisasterId) || parsedDisasterId < 1) {
      setChatMessages([]);
      setChatState('error');
      return;
    }

    setChatState('loading');
    let stopRealtime: (() => void) | undefined;
    void (async () => {
      try {
        await getChatRoom(parsedDisasterId);
        const history = await getChatHistory(parsedDisasterId);
        setChatMessages(history.items);
        setChatState('loaded');
        const accessToken = await getStoredAccessToken();
        if (!accessToken) throw new Error('Authentication is required.');
        stopRealtime = connectToDisasterChat({
          disasterId: parsedDisasterId,
          accessToken,
          onMessage: (incoming) =>
            setChatMessages((current) =>
              current.some((item) => item.dcId === incoming.dcId)
                ? current
                : [...current, incoming],
            ),
          onError: () => setChatState('error'),
        });
      } catch {
        setChatMessages([]);
        setChatState('error');
      }
    })();

    return () => {
      stopRealtime?.();
    };
  }, [disasterId]);

  const sendMessage = async (): Promise<void> => {
    const parsedDisasterId = Number(disasterId);
    if (!Number.isSafeInteger(parsedDisasterId) || parsedDisasterId < 1 || message.trim() === '') {
      return;
    }
    try {
      const sent = await sendChatMessage(parsedDisasterId, {
        message,
      });
      setChatMessages((current) =>
        current.some((item) => item.dcId === sent.dcId)
          ? current
          : [...current, sent],
      );
      setMessage('');
    } catch {
      setChatState('error');
    }
  };

  const readAnnouncement = async (announcementId: number): Promise<void> => {
    try {
      await markAnnouncementRead(announcementId);
    } catch {
      setAnnouncementState('error');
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
          <TextInput
            accessibilityLabel="Chat message"
            onChangeText={setMessage}
            placeholder="Type a message"
            style={styles.input}
            value={message}
          />
          <Pressable accessibilityRole="button" onPress={() => void sendMessage()} style={styles.button}>
            <Text style={styles.buttonText}>Send</Text>
          </Pressable>
        </View>
      ) : null}

      {tab === 'announcements' ? (
        <View style={styles.panel}>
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
                    onPress={() => void readAnnouncement(item.anId)}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.buttonText}>Mark read</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      ) : null}

      {tab === 'notifications' ? (
        <View style={styles.panel}>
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
        </View>
      ) : null}

      {tab === 'device' ? (
        <View style={styles.panel}>
          <TextInput
            accessibilityLabel="Device token"
            onChangeText={setDeviceToken}
            placeholder="Push device token"
            secureTextEntry
            style={styles.input}
            value={deviceToken}
          />
          <Text style={styles.meta}>Platform: {platform}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={device.loading}
            onPress={() => void device.register(deviceToken, platform)}
            style={styles.button}
          >
            <Text style={styles.buttonText}>{device.loading ? 'Registering...' : 'Register device'}</Text>
          </Pressable>
          {device.error ? (
            <Text accessibilityRole="alert" style={styles.error}>{device.error}</Text>
          ) : null}
          {device.device ? (
            <Text>Registered device ID: {device.device.udId}</Text>
          ) : null}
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
