// Keeps the game usable with no signal. Bump VERSION when files change.
const VERSION = 'jsc713-v19';
const FILES = ['./', 'control', 'css/game.css', 'css/control.css', 'js/game.js', 'js/control.js', 'js/core.js', 'js/missions.js', 'js/art.js', 'js/audio.js', 'js/photos.js', 'js/film.js', 'fonts/bungee.woff2', 'fonts/barlow-400.woff2', 'fonts/barlow-600.woff2', 'fonts/elite.woff2', 'icon.svg', 'control.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jsc713-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/') || u.pathname.endsWith('.mp4')) return; // film.js keeps the videos
  // Fresh copy when there is signal, saved copy after 3 seconds or on failure.
  e.respondWith((async () => {
    const c = await caches.open(VERSION), saved = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!saved) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => saved), new Promise(r => setTimeout(() => r(saved), 3000))]);
  })());
});

// Alerts for Mission Control.
self.addEventListener('push', e => {
  let n = e.notification || {}; try { n = e.data.json().notification; } catch {}
  e.waitUntil(self.registration.showNotification(n.title || 'Mission Control', { body: n.body || 'News from the crew.', icon: 'icon-192.png', data: { url: n.navigate || n.data?.url } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const page = all.find(c => new URL(c.url).pathname.endsWith('/control'));
    const url = new URL(e.notification.data?.url || 'control', self.registration.scope).href;
    if (!page) return self.clients.openWindow(url);
    await page.focus().catch(() => {});
    page.postMessage({ open: url });
  })());
});
