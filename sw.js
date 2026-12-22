/* Xprove service worker.
   Rules, in order:
   1. Only same-origin GETs are touched. Anything cross-origin - the account read and the account
      write - passes straight to the network and is never stored. A cached account document is a
      stale answer pretending to be a fresh one, and that is worse than no answer.
   2. Only a 200 from this origin is stored.
   3. The app shell is served from the cache first and refreshed in the background, so an open is
      instant and a new build still lands on the next visit.
   4. A request that is not a page never gets index.html back. A JSON read must fail as a failed
      read, not as a page.
   5. A new build tells the page, and the page offers one button to update. */
const CACHE = 'xprove-v210s-49';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((list) => list.forEach((c) => c.postMessage({ type: 'lb-update', cache: CACHE })))
  );
});

function sameOrigin(url) {
  try { return new URL(url, self.location.href).origin === self.location.origin; }
  catch (e) { return false; }
}

function isPage(request, url) {
  try {
    if (request.mode === 'navigate') return true;
    const u = new URL(url, self.location.href);
    const p = u.pathname.replace(/\/+$/, '');
    return p.endsWith('/index.html') || p === '' || p.endsWith('/');
  } catch (e) { return false; }
}

// Cache first, network second, and the network answer refreshes the cache for the next open.
function staleWhileRevalidate(e) {
  return caches.open(CACHE).then((c) => c.match(e.request).then((hit) => {
    const net = fetch(e.request).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        c.put(e.request, res.clone()).catch((err) => { self.__lbLog('sw-put', err); });
      }
      return res;
    }).catch((err) => {
      self.__lbLog('sw-fetch', err);
      return hit || (isPage(e.request, e.request.url) ? c.match('./index.html') : undefined);
    });
    return hit || net;
  }));
}

self.__lbLog = function (area, err) {
  try { console.warn('[xprove-sw] ' + area + ': ' + ((err && err.message) || err)); } catch (e) { /* nothing to log to */ }
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (!sameOrigin(req.url)) return;
  if (isPage(req, req.url)) { e.respondWith(staleWhileRevalidate(e)); return; }
  e.respondWith(staleWhileRevalidate(e));
});

// Signing out, or any request from the page to forget cached pages: everything except this build's
// shell goes, and inside the shell anything that is not this origin goes with it.
self.addEventListener('message', (e) => {
  const data = e.data || {};
  if (data.type !== 'lb-purge') return;
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => (k === CACHE ? null : caches.delete(k)))))
      .then(() => caches.open(CACHE))
      .then((c) => c.keys().then((reqs) => Promise.all(reqs
        .filter((r) => !sameOrigin(r.url))
        .map((r) => c.delete(r)))))
      .then(() => { if (e.source && e.source.postMessage) e.source.postMessage({ type: 'lb-purged' }); })
  );
});
