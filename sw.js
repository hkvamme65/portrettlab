'use strict';
// Bump for each release that changes any precached file.
const CACHE = 'portrettlab-v1.0.0';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'matcher.js', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'vendor/face-api.js',
  ...['tiny_face_detector', 'face_landmark_68_tiny', 'face_recognition'].flatMap(name => [
    `models/${name}_model.bin`, `models/${name}_model-weights_manifest.json`,
  ]),
];
const URLS = new Set(FILES.map(file => new URL(file, self.registration.scope).href));
const HOME = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll([...URLS]);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await Promise.all((await caches.keys()).filter(key => key.startsWith('portrettlab-') && key !== CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !URLS.has(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request.mode === 'navigate' ? HOME : request);
    return cached || fetch(request);
  })());
});
