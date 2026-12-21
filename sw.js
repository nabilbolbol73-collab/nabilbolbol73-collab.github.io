/* Xprove: one file, cached whole, so it opens with no connection.
   The cache name carries the build, so a phone that already has an older one picks this one up on the
   next visit. It did not: v210b, c, d and e all shipped the same cache name and the same bytes, so the
   browser saw no new service worker, install never ran, and a cache-first handler kept serving the old
   page. Two things fix that for good: a cache name that changes with this build, and a network-first
   fetch for the app page itself, so a new build shows up on the next open even if nobody bumps a
   string. Offline still works, because the network-first path falls back to the cache. */
const CACHE = 'xprove-v210m-40';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The app page and the root: the network answers first, so the phone always runs the build that is
// actually deployed. No connection, or a failed request, and the cached copy answers instead.
function isAppPage(url) {
  try {
    const u = new URL(url, self.location.href);
    const p = u.pathname.replace(/\/+$/, '');
    return p.endsWith('/index.html') || p === '' || p.endsWith('/') || u.search === '';
  } catch (e) { return false; }
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate' || isAppPage(e.request.url)) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return hit;
      return fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
