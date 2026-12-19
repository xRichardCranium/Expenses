// Offline support. Bump VERSION when you change any file so phones pick up the update.
const VERSION = 'v1.6.3';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'js/db.js', 'js/merchants.js', 'js/logic.js', 'js/receipt.js',
  'js/backup.js', 'js/importer.js', 'js/statements.js', 'js/setup.js', 'js/app.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open('shell-' + VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('shell-') && k !== 'shell-' + VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Dropbox calls go straight to the network
  const isVendor = url.pathname.includes('/vendor/');
  const cacheName = isVendor ? 'ocr-engine' : 'shell-' + VERSION;
  e.respondWith(caches.open(cacheName).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, isVendor ? {} : { cache: 'no-cache' }).then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; });
    if (hit) { if (!isVendor) net.catch(() => {}); return hit; } // shell: serve cached, refresh in background
    return net;
  }));
});
