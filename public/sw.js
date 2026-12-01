/* Cooperative Management System — service worker: makes the app installable, opens instantly, and shows push notifications. */
const VERSION = 'coopms-9-2-0';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.png', 'icons/badge-96.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// App shell only. Firebase and /api traffic never touches the cache, so figures are always live.
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.indexOf('/api/') === 0) return;
  if (/\.pdf$/i.test(url.pathname)) return;                    // a paper opened in its own tab (About us): the browser handles it, and it is never mistaken for the app page
  if (req.mode === 'navigate') {                               // newest page when online, saved copy when offline
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('index.html', copy)); return res; }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; })));
});

self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (err) { p = { data: { body: e.data ? e.data.text() : '' } }; }
  const d = Object.assign({}, p.notification || {}, p.data || {});
  const title = d.title || "Your Cooperative", body = d.body || '', link = d.link || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.focused && c.visibilityState === 'visible');
    if (open) { open.postMessage({ type: 'gw-push', title, body, link }); return null; }       // app is on screen: it shows its own toast
    return self.registration.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: d.tag || 'gw', renotify: true, data: { link } });
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    if (list.length) { list[0].postMessage({ type: 'gw-open', link }); return list[0].focus(); }
    return self.clients.openWindow('./' + (link ? '#' + link : ''));
  }));
});
