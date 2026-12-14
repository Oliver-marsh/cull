/* Cull service worker (generated at build time from src/sw-template.js).
   Caches the app's own files so it works offline. It never touches requests
   to other sites, and your photos are never fetched over the network. */
const VERSION = '__VERSION__';
const CACHE = `cull-${VERSION}`;
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cull-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Pages: try the network first so updates show up, fall back to the cache offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE);
          const path = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
          return (
            (await cache.match(url.pathname, { ignoreVary: true })) ||
            (await cache.match(path, { ignoreVary: true })) ||
            (await cache.match(url.pathname.startsWith('/app') ? '/app/' : '/')) ||
            Response.error()
          );
        }),
    );
    return;
  }

  // Everything else (hashed assets, icons): cache first.
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
