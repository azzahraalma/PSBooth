/**
 * Offline PWA Service Worker
 * Menyimpan seluruh modul, aset brand PSTORE, dan frame Canva ke cache perangkat.
 */
const CACHE_NAME = 'taman-hiburan-pstore-v6';
const CORE_ASSETS = [
  './',
  './index.html',
  './unduh.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/frame-engine.js',
  './js/gpu-pipeline.js',
  './js/audio-fx.js',
  './js/gif-encoder.js',
  './js/qr-generator.js',
  './assets/brand/pstore-icon.png',
  './assets/brand/pstore-logo.png',
  './assets/brand/pstore-owner.png',
  './assets/brand/pstore-building.png',
  './assets/frames/manifest.json',
  './assets/frames/taman-hiburan-pstore-6.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(CORE_ASSETS);
        const res = await fetch('./assets/frames/manifest.json', { cache: 'no-cache' });
        if (res.ok) {
          const data = await res.json();
          const frameUrls = (data?.frames || []).map((f) => f.src).filter(Boolean);
          await Promise.allSettled(frameUrls.map((u) => cache.add(u)));
        }
      } catch {}
    })()
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
