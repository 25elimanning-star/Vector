// Service worker: makes the app open instantly and work with no internet.
// Files are served from the phone's cache, then quietly refreshed from GitHub in the background,
// so code updates show up the next time you open the app.
// Change VERSION to force an "Update ready" banner right away.
const VERSION = 'vector-v12';
const FILES = [
  './', './index.html', './manifest.json', './css/style.css',
  './js/app.js', './js/db.js', './js/defaults.js', './js/logic.js', './js/util.js', './js/ui.js',
  './js/charts.js', './js/sound.js', './js/content.js', './js/totals.js', './js/morning.js', './js/today.js', './js/sync.js',
  './js/views/home.js', './js/views/checkin.js', './js/views/trends.js', './js/views/week.js',
  './js/views/settings.js', './js/views/sheets.js', './js/views/habit.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];
const LOCAL = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const fresh = fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  });
  if (LOCAL) { // while developing on a computer: always try the newest file first
    e.respondWith(fresh.catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => {
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh.catch(() => caches.match('./index.html'));
  }));
});
