/**
 * sw.js — Service Worker Arsip Digital
 *
 * Strategi: injectManifest (Workbox menyuntikkan precache manifest ke sini)
 * - Precache: semua aset build (JS, CSS, HTML)
 * - Runtime cache: Appwrite Storage files (CacheFirst, TTL 7 hari)
 * - Runtime cache: Google Fonts (StaleWhileRevalidate)
 * - Background Sync: sinkronisasi sync_queue saat online kembali
 * - Offline fallback: sajikan index.html untuk semua navigasi
 */

import { clientsClaim } from 'workbox-core';
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate, NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { BackgroundSyncPlugin } from 'workbox-background-sync';

// ─── Claim clients segera setelah SW aktif ────────────────────────────────
self.skipWaiting();
clientsClaim();

// ─── Precache (manifest disuntikkan oleh vite-plugin-pwa saat build) ─────
// Array __WB_MANIFEST berisi semua aset yang di-precache.
precacheAndRoute(self.__WB_MANIFEST || []);
cleanupOutdatedCaches();

// ─── Navigation fallback → index.html (SPA) ──────────────────────────────
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api\//, /^\/shared\//],
  })
);

// ─── Runtime Cache: Appwrite Storage files ────────────────────────────────
registerRoute(
  ({ url }) =>
    url.origin === 'https://cloud.appwrite.io' &&
    url.pathname.includes('/storage/'),
  new CacheFirst({
    cacheName: 'appwrite-storage-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 7 * 24 * 60 * 60, // 7 hari
        purgeOnQuotaError: true,
      }),
    ],
  })
);

// ─── Runtime Cache: Appwrite API (documents, categories) ─────────────────
registerRoute(
  ({ url }) =>
    url.origin === 'https://cloud.appwrite.io' &&
    url.pathname.includes('/databases/'),
  new NetworkFirst({
    cacheName: 'appwrite-api-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: 24 * 60 * 60, // 1 hari
        purgeOnQuotaError: true,
      }),
    ],
    networkTimeoutSeconds: 5,
  })
);

// ─── Runtime Cache: Google Fonts ─────────────────────────────────────────
registerRoute(
  ({ url }) =>
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com',
  new StaleWhileRevalidate({
    cacheName: 'google-fonts-v1',
    plugins: [
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 365 * 24 * 60 * 60 }),
    ],
  })
);

// ─── Background Sync: sync_queue ─────────────────────────────────────────
// Workbox BackgroundSyncPlugin akan otomatis mengantrekan request
// yang gagal dan mencoba ulang saat koneksi pulih.
const bgSyncPlugin = new BackgroundSyncPlugin('arsip-sync-queue', {
  maxRetentionTime: 24 * 60,   // Simpan hingga 24 jam (menit)
  onSync: async ({ queue }) => {
    let entry;
    while ((entry = await queue.shiftRequest())) {
      try {
        await fetch(entry.request);
      } catch (err) {
        await queue.unshiftRequest(entry);
        throw err;
      }
    }
    // Beritahu semua client bahwa sync selesai
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(c => c.postMessage({ type: 'SYNC_QUEUE', status: 'done' }));
  },
});

// ─── Sync event (legacy Push API / manual trigger) ───────────────────────
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-queue') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clients) => {
        clients.forEach(c => c.postMessage({ type: 'SYNC_QUEUE' }));
      })
    );
  }
});

// ─── Message handler dari aplikasi ───────────────────────────────────────
self.addEventListener('message', (event) => {
  // Paksa SW update segera
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  // Trigger manual sync
  if (event.data?.type === 'TRIGGER_SYNC') {
    self.clients.matchAll({ type: 'window' }).then((clients) => {
      clients.forEach(c => c.postMessage({ type: 'SYNC_QUEUE' }));
    });
  }
});

// ─── Push notification (opsional, untuk notifikasi berbagi dokumen) ───────
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title || 'Arsip Digital', {
      body: data.body || '',
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.openWindow(event.notification.data?.url || '/')
  );
});