// Sree Vasavi Transport — Service Worker for Driver Live Tracking PWA
const _SW_VERSION = 'svt-tracker-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Keep service worker responsive for background sync messages from open tabs
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SVT_KEEP_ALIVE_PING') {
    if (event.source) {
      event.source.postMessage({
        type: 'SVT_KEEP_ALIVE_ACK',
        timestamp: new Date().toISOString(),
      });
    }
  }
});

// Handle Background Sync tag when browser restores connectivity
self.addEventListener('sync', (event) => {
  if (event.tag === 'svt-location-sync') {
    event.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'SVT_FLUSH_PENDING_PINGS' });
        });
      })
    );
  }
});

// Simple network-first fetch handler (never breaks Vite dev/build assets)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
