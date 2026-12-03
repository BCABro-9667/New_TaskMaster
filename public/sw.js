const CACHE_NAME = 'taskmaster-cache-v7';
const PRECACHE_ASSETS = [
  '/manifest.json',
  '/icon-32x32.png',
  '/icon-48x48.png',
  '/icon-96x96.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/logo.png',
  '/favicon.ico',
];

const STATIC_ASSET_CACHE_TIME = 30 * 24 * 60 * 60; // 30 days

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(
          PRECACHE_ASSETS.map((url) => new Request(url, { cache: 'reload' }))
        );
      })
      .then(() => {
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('Service Worker: Pre-caching failed:', error);
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME && cacheName !== 'taskmaster-auth-v1') {
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (
    event.request.method !== 'GET' ||
    !event.request.url.startsWith(self.location.origin)
  ) {
    return;
  }

  const url = new URL(event.request.url);

  // Never intercept Next.js internal assets/chunks, API routes, or HTML navigations
  // so chunk hashes and SSR redirects are always fresh and never stall on SW stream tees.
  if (
    url.pathname.startsWith('/_next/') ||
    url.pathname.startsWith('/api/') ||
    event.request.mode === 'navigate'
  ) {
    return;
  }

  // Strategy: Cache First with expiration for static assets (icons, manifest, images)
  if (PRECACHE_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            const dateHeader = cachedResponse.headers.get('date');
            if (dateHeader) {
              const cachedTime = new Date(dateHeader).getTime();
              const age = (Date.now() - cachedTime) / 1000;
              if (age < STATIC_ASSET_CACHE_TIME) {
                return cachedResponse;
              }
            } else {
              return cachedResponse;
            }
          }

          return fetch(event.request).then((networkResponse) => {
            if (networkResponse.ok) {
              const cacheableResponse = networkResponse.clone();
              cache.put(event.request, cacheableResponse);
            }
            return networkResponse;
          });
        });
      })
    );
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-offline-changes') {
    event.waitUntil(
      self.clients.matchAll().then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'SYNC_OFFLINE_DATA' });
        });
      })
    );
  }
});