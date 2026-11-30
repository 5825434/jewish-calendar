const scope = self.registration.scope;
const cachePrefix = 'jewish-calendar:' + scope + ':';
const cacheName = cachePrefix + BUILD_VERSION;
const assets = BUILD_FILES.map(file => new URL(file, scope).href);
const index = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key)))),
    self.clients.claim(),
  ]));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match(index)));
  } else if (assets.includes(request.url)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(request, { ignoreVary: true })) ?? fetch(request)));
  }
});
