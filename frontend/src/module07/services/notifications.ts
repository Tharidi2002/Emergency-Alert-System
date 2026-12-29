import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { registerDeviceToken } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForEmergencyNotifications(): Promise<void> {
  if (Platform.OS === 'web') {
    const vapidKey = process.env.EXPO_PUBLIC_FIREBASE_VAPID_KEY;
    if (!vapidKey) return;
    try {
      const [{ getMessaging, getToken, isSupported }, { default: firebaseApp }] = await Promise.all([
        import('firebase/messaging'),
        import('../config/firebase'),
      ]);
      if (!(await isSupported())) return;
      const token = await getToken(getMessaging(firebaseApp), { vapidKey });
      if (token) await registerDeviceToken(token, 'Web');
    } catch {
      // Web push requires a Firebase VAPID key and a registered service worker.
    }
    return;
  }

  const current = await Notifications.getPermissionsAsync();
  const permission = current.status === 'granted'
    ? current
    : await Notifications.requestPermissionsAsync();
  if (permission.status !== 'granted') return;

  const token = await Notifications.getDevicePushTokenAsync();
  const platform = Platform.OS === 'android' ? 'Android' : 'iOS';
  await registerDeviceToken(String(token.data), platform);
}
