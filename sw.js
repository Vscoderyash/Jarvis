const CACHE = 'jarvis-shell-v11';
const SHELL = ['/', '/manifest.webmanifest', '/jarvis-icon.svg', '/icons/jarvis-192.png', '/icons/jarvis-512.png', '/assets/jarvis-grammar.js', '/assets/jarvis-mobile.css', '/assets/jarvis-adaptive.css', '/assets/jarvis-voice.js', '/assets/jarvis-reactbits.css', '/assets/jarvis-reactbits.js', '/assets/jarvis-improve.js', '/assets/jarvis-improve-core.mjs', '/assets/jarvis-improve.css', '/assets/jarvis-admin.js'];
SHELL.push('/assets/jarvis-provider-dialog.js', '/assets/jarvis-provider-dialog.css', '/assets/jarvis-live-workspace.js', '/assets/jarvis-live-workspace.css', '/assets/jarvis-schedule.js', '/assets/jarvis-schedule.css');

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) void caches.open(CACHE).then(cache => cache.put('/', response.clone()));
      return response;
    }).catch(async () => (await caches.match(request)) || (await caches.match('/'))));
    return;
  }
  if (SHELL.includes(url.pathname) || ['/assets/jarvis-provider-dialog.js', '/assets/jarvis-provider-dialog.css'].includes(url.pathname)) {
    if (/\.(js|mjs|css)$/.test(url.pathname)) {
      event.respondWith(fetch(request).then(response => {
        if (response.ok) void caches.open(CACHE).then(cache => cache.put(request, response.clone()));
        return response;
      }).catch(() => caches.match(request)));
      return;
    }
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) void caches.open(CACHE).then(cache => cache.put(request, response.clone()));
      return response;
    })));
  }
});
