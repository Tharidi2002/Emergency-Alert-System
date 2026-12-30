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
      const [{ getMessaging, getToken, isSupported }, { default: firebaseApp, firebaseConfig }] =
        await Promise.all([import('firebase/messaging'), import('../config/firebase')]);
      if (!(await isSupported())) return;

      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      await registration.update();
      const activeWorker = registration.active || registration.waiting || registration.installing;
      if (!activeWorker) return;

      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          navigator.serviceWorker.removeEventListener('message', onMessage);
          reject(new Error('Firebase messaging service worker did not initialize.'));
        }, 5000);
        const onMessage = (event: MessageEvent<{ type?: string }>) => {
          if (event.data?.type !== 'DMEAS_FIREBASE_READY') return;
          window.clearTimeout(timeout);
          navigator.serviceWorker.removeEventListener('message', onMessage);
          resolve();
        };
        navigator.serviceWorker.addEventListener('message', onMessage);
        activeWorker.postMessage({ type: 'DMEAS_INIT_FIREBASE', config: firebaseConfig });
      });

      const token = await getToken(getMessaging(firebaseApp), {
        vapidKey,
        serviceWorkerRegistration: registration,
      });
      if (token) await registerDeviceToken(token, 'Web');
      /*
      Issue: The PR #4 fallback swallowed setup failures. Preserve its non-blocking
      behavior as a comment while retaining the testing-side diagnostic warning.
      Original PR #4 fallback:
      } catch {
        // The app still works without push notifications.
      }
      */
    } catch (error) {
      // Issue: Web push setup can fail without blocking the dashboard; log the cause and continue.
      console.warn('Emergency notification registration failed.', error);
    }
    return;
  }

  const current = await Notifications.getPermissionsAsync();
  const permission =
    current.status === 'granted' ? current : await Notifications.requestPermissionsAsync();
  if (permission.status !== 'granted') return;

  const token = await Notifications.getDevicePushTokenAsync();
  const platform = Platform.OS === 'android' ? 'Android' : 'iOS';
  await registerDeviceToken(String(token.data), platform);
}
