/* Xprove service worker, v210p.

   What it does: keeps the app's own files so it opens with no connection, and nothing else.
   What it never does: touch a request that is not for this site's own shell. Before v210p the page
   test was `u.search === ''`, which is true for every GET without a query string, so the account's
   Firestore read (and the sign-in calls) were cached and, with no connection, answered from the cache
   as if they were fresh. Now:
     - not a GET, or another origin  -> not intercepted at all (account data never enters a cache);
     - the app page                  -> answered from the cache at once, and checked against the server
                                        in the background (a conditional request, never the browser cache), because GitHub Pages
                                        sends max-age=600 and a plain fetch would keep serving an old
                                        build from the browser cache for ten minutes;
     - icons and manifest            -> cache first;
     - anything else on this origin  -> not intercepted.
   A changed page is put in the cache and the open page is told, so it can offer "update". Unchanged,
   the check is a 304 and nothing is downloaded. */
const BUILD = 'v210p';
const PREFIX = 'xprove-';
const CACHE = PREFIX + BUILD;
const SHELL = ['./index.html', './manifest.webmanifest', './icon.png', './icon-192.png', './icon-512.png'];
const INDEX = new URL('./index.html', self.registration.scope).href;
const ROOT = new URL('./', self.registration.scope).href;
const ASSETS = new Set(SHELL.slice(1).map((p) => new URL(p, self.registration.scope).href));

async function tell(msg) {
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  all.forEach((c) => { try { c.postMessage(msg); } catch (e) {} });
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload' skips the browser's own cache: a build installed within ten minutes of the last one
    // must not be filled with the old files.
    await Promise.all(SHELL.map(async (p) => {
      const res = await fetch(new Request(p, { cache: 'reload' }));
      if (!res.ok) throw new Error('shell file failed: ' + p + ' ' + res.status);
      await cache.put(new URL(p, self.registration.scope).href, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Only this app's own caches: on a github.io address other projects share the same origin.
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.indexOf(PREFIX) === 0 && k !== CACHE).map((k) => caches.delete(k)));
    // Belt and braces: nothing from another origin belongs in the cache.
    const cache = await caches.open(CACHE);
    const reqs = await cache.keys();
    await Promise.all(reqs.filter((r) => new URL(r.url).origin !== self.location.origin).map((r) => cache.delete(r)));
    await self.clients.claim();
    await tell({ type: 'SW_ACTIVATED', build: BUILD });
  })());
});

function sameResponse(a, b) {
  const ea = a.headers.get('etag'), eb = b.headers.get('etag');
  if (ea && eb) return ea === eb;
  const la = a.headers.get('last-modified'), lb = b.headers.get('last-modified');
  if (la && lb) return la === lb;
  return Promise.all([a.clone().text(), b.clone().text()]).then((t) => t[0] === t[1]);
}

// Asks the server whether the page changed. Resolves with the response when it did (already stored),
// and rejects when it could not ask.
async function revalidate() {
  const cache = await caches.open(CACHE);
  const had = await cache.match(INDEX);
  // The question is asked with the validator this worker stored itself, and without the browser's
  // cache: a 4 MB page is not always kept by the browser, and then a plain 'no-cache' fetch would
  // download all of it again on every open. A 304 means the page is the one already held.
  const etag = had && had.headers.get('etag');
  const res = await fetch(INDEX, etag ? { cache: 'no-store', headers: { 'If-None-Match': etag } } : { cache: 'no-cache' });
  if (res.status === 304 && had) return had;
  if (!res.ok || res.type !== 'basic') throw new Error('page check failed: ' + res.status);
  if (had && (await sameResponse(had, res))) return res;
  await cache.put(INDEX, res.clone());
  if (had) await tell({ type: 'PAGE_CHANGED', build: BUILD });
  return res;
}

async function answerPage(refresh) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(INDEX);
  if (hit) return hit;
  try { return await refresh; } catch (err) {
    return new Response('Xprove needs a connection the first time it opens.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  if (req.mode === 'navigate' || u.href === INDEX || u.href === ROOT) {
    // A navigation inside this scope is the app page whatever its query string is.
    if (req.mode === 'navigate' && u.href.indexOf(ROOT) !== 0) return;
    const refresh = revalidate();
    e.waitUntil(refresh.catch(() => {}));
    e.respondWith(answerPage(refresh));
    return;
  }
  if (ASSETS.has(u.href)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(u.href)).then((hit) => hit || fetch(req)));
  }
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'CHECK') e.waitUntil(revalidate().catch(() => {}));
});
