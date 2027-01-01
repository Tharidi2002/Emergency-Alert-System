/* Firebase Cloud Messaging service worker for web background notifications. */
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');

// Shows the alert, also when DMEAS is in the background or its tab is closed.
// It does not need the Firebase settings, because the browser forgets them when this file sleeps.
self.addEventListener('push', (event) => {
  const { data = {} } = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title || 'DMEAS emergency alert', {
      body: data.body || 'You have a new emergency notification.',
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'DMEAS_INIT_FIREBASE' || !event.data.config) return;

  try {
    if (!firebase.apps.length) firebase.initializeApp(event.data.config);
    firebase.messaging();
    event.source?.postMessage({ type: 'DMEAS_FIREBASE_READY' });
  } catch (error) {
    event.source?.postMessage({ type: 'DMEAS_FIREBASE_ERROR', message: String(error) });
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
