'use strict';

// Firebase Cloud Messaging service worker for SeeUs Web Push.
// Scope: /firebase-messaging/ (separate from the SeeUs static-shell worker at scope /).
// This file handles background push messages and notification clicks only.
// It does not touch caching, fetch, or any SeeUs shell behavior.

importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyBIv9nI50TEHIrkDMgaxkKgy3r-0nbS71A',
  appId: '1:1000936716335:web:ed34db929d41efcf11eeda',
  messagingSenderId: '1000936716335',
  projectId: 'seeus-app-9583f',
  authDomain: 'seeus-app-9583f.firebaseapp.com',
  storageBucket: 'seeus-app-9583f.firebasestorage.app',
});

const messaging = firebase.messaging();

// Background push message: display a notification (if the payload carries one).
messaging.onBackgroundMessage((payload) => {
  console.log('[SeeUs FCM SW] Background message received:', payload);

  const notification = payload.notification || {};
  const title = notification.title || 'SeeUs';
  const options = {
    body: notification.body || '',
    icon: '/icons/Icon-192.png',
    badge: '/icons/Icon-192.png',
    data: payload.data || {},
    tag: payload.data?.chatId ? `chat-${payload.data.chatId}` : 'seeus-default',
  };

  return self.registration.showNotification(title, options);
});

// Notification click: focus an existing SeeUs window, or open a new one.
// Navigates to the route specified in the notification data payload when available.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const route = data.route || data.click_action || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        // Focus an existing same-origin window.
        for (const client of clients) {
          if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
            return client.focus().then((focusedClient) => {
              if (focusedClient && route && route !== '/') {
                focusedClient.postMessage({
                  type: 'FCM_NOTIFICATION_CLICK',
                  route,
                  data,
                });
              }
              return focusedClient;
            });
          }
        }
        // No existing window: open a fresh one and pass the route via postMessage
        // so the page can navigate to the conversation after load.
        return self.clients.openWindow('/').then((client) => {
          if (client && route && route !== '/') {
            return client.postMessage({
              type: 'FCM_NOTIFICATION_CLICK',
              route,
              data,
            });
          }
          return client;
        });
      })
  );
});
