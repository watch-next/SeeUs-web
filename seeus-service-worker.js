'use strict';

// SeeUs PWA — Custom Service Worker (Phase 3)
// Versioned cache namespace for static application shell only.
// Flutter generates its own flutter_service_worker.js at build time
// (self-unregisters, no caching) — this file is independent and does not
// compete with it. No firebase-messaging-sw.js is created here (Phase 4).

const CACHE_NAME = 'seeus-static-v1';
const OLD_CACHE_PREFIX = 'seeus-static-';

// Explicit allowlist of same-origin shell / static assets only.
// No Supabase API responses, no auth endpoints, no POST requests,
// no third-party resources, no user-specific or private content.
// (19 assets)
const SHELL_ASSETS = [
  '/',
  '/flutter_bootstrap.js',
  '/flutter.js',
  '/main.dart.js',
  '/manifest.json',
  '/favicon.png',
  '/icons/Icon-180.png',
  '/icons/Icon-192.png',
  '/icons/Icon-512.png',
  '/icons/Icon-maskable-192.png',
  '/icons/Icon-maskable-512.png',
  '/assets/AssetManifest.bin.json',
  '/assets/FontManifest.json',
  '/assets/fonts/MaterialIcons-Regular.otf',
  '/assets/packages/cupertino_icons/assets/CupertinoIcons.ttf',
  '/assets/assets/channels.m3u',
  '/assets/assets/splash/splash.png',
  '/canvaskit/canvaskit.js',
  '/canvaskit/canvaskit.wasm',
];

// Install: populate the shell cache. Individual asset failures do not
// abort caching of the remaining assets.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.all(
        SHELL_ASSETS.map((url) =>
          fetch(new Request(url, { credentials: 'omit' })).then((response) => {
            if (response.ok) {
              return cache.put(url, response);
            }
            return null;
          }).catch((error) => {
            console.warn('[SeeUs SW] Failed to cache', url, error);
          })
      ));
    })
  );
  self.skipWaiting();
});

// Activate: clean up only SeeUs-owned obsolete caches.
// Never touches caches owned by other origins or Flutter's generated worker.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name.startsWith(OLD_CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Fetch: route requests by type.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never intercept non-GET requests (POST, PUT, DELETE, etc.).
  if (request.method !== 'GET') return;

  // Only handle same-origin requests. Third-party resources (AdSense,
  // passkeys bundle, etc.) are left to the network untouched.
  if (url.origin !== self.location.origin) return;

  // Navigation requests: try the network first; fall back to the cached
  // application shell so deep links still resolve offline. The shell is
  // retrieved from the SeeUs-owned cache only, never from unrelated caches.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.open(CACHE_NAME).then((cache) => cache.match('/'))
      )
    );
    return;
  }

  // Shell assets: cache-first with network fallback.
  if (SHELL_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          // Cache successful same-origin responses for future visits.
          if (response.ok && response.type === 'basic') {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        });
      })
    );
    return;
  }

  // Everything else (Supabase API, auth endpoints, dynamic content):
  // network only — never cached, never intercepted.
  event.respondWith(fetch(request));
});
