/* Firebase Cloud Messaging service worker for web background notifications. */
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');

let messaging;

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'DMEAS_INIT_FIREBASE' || !event.data.config) return;

  try {
    if (!firebase.apps.length) firebase.initializeApp(event.data.config);
    messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      const notification = payload.notification || {};
      const title = notification.title || 'DMEAS emergency alert';
      const options = {
        body: notification.body || 'You have a new emergency notification.',
        icon: '/assets/images/icon.png',
        data: payload.data || {},
      };
      self.registration.showNotification(title, options);
    });
    event.source?.postMessage({ type: 'DMEAS_FIREBASE_READY' });
  } catch (error) {
    event.source?.postMessage({ type: 'DMEAS_FIREBASE_ERROR', message: String(error) });
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
