/* ZeroSignal service worker (v4).
 * - Prompt-based updates: does NOT call skipWaiting() automatically; waits for { type: 'SKIP_WAITING' }.
 * - App shell: cache-first for static assets, network-first for navigations (offline falls back to cached shell).
 * - Public key: stale-while-revalidate in a separate runtime cache, so signature checks work offline.
 * - Verified media LRU: bounded cache (max 20 entries) ONLY for full HTTP 200 GET responses to
 *   res.cloudinary.com media (TTS audio & low-res hazard thumbnails). Skips Range requests, 206, no-store/private.
 * - Logout safety: { type: 'PURGE_RUNTIME' } deletes runtime + media caches without breaking the offline shell.
 * - Every other /api and /socket.io request is NEVER cached.
 */
const SHELL_CACHE = 'zerosignal-shell-v4';
const RUNTIME_CACHE = 'zerosignal-runtime-v3';
const MEDIA_CACHE = 'zerosignal-media-v3';
const MEDIA_LRU_MAX = 20;
const KEEP_CACHES = new Set([SHELL_CACHE, RUNTIME_CACHE, MEDIA_CACHE]);
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/manifest-light.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png'];

function isCacheableMediaRequest(req, url) {
  if (req.method !== 'GET') return false;
  if (req.headers?.get?.('range')) return false;
  if (url.hostname === 'res.cloudinary.com') return true;
  return false;
}

function isCacheableMediaResponse(res) {
  if (!res || res.status !== 200) return false;
  const cc = (res.headers?.get?.('cache-control') || '').toLowerCase();
  if (cc.includes('no-store') || cc.includes('private')) return false;
  return true;
}

async function putWithLru(cache, req, res, maxEntries) {
  await cache.delete(req);
  await cache.put(req, res);
  const keys = await cache.keys();
  while (keys.length > maxEntries) {
    const oldest = keys.shift();
    if (oldest) await cache.delete(oldest);
  }
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP_CACHES.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  const type = e.data?.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (type === 'PURGE_RUNTIME') {
    e.waitUntil(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith('zerosignal-runtime') || k.startsWith('zerosignal-media'))
              .map((k) => caches.delete(k)),
          ),
        ),
    );
    return;
  }
  if (type === 'CACHE_ASSETS') {
    const urls = (e.data.urls ?? []).filter((u) => u.startsWith(`${self.location.origin}/assets/`));
    e.waitUntil(caches.open(SHELL_CACHE).then((c) => Promise.all(urls.map((u) => c.match(u).then((hit) => hit ?? c.add(u).catch(() => {}))))));
    return;
  }
  if (type === 'PRIME') {
    const apiBase = e.data.apiUrl ?? '';
    e.waitUntil(
      fetch(`${apiBase}/api/alerts/public-key`)
        .then((r) => (r.ok ? caches.open(RUNTIME_CACHE).then((c) => c.put(`${apiBase}/api/alerts/public-key`, r)) : null))
        .catch(() => {}),
    );
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Public Ed25519 verification key only — allowed offline via stale-while-revalidate.
  if (url.pathname === '/api/alerts/public-key') {
    e.respondWith(
      caches.open(RUNTIME_CACHE).then(async (c) => {
        const cached = await c.match(req);
        const fresh = fetch(req)
          .then((r) => {
            if (r.status === 200) c.put(req, r.clone());
            return r;
          })
          .catch(() => cached);
        return cached ?? fresh;
      }),
    );
    return;
  }

  // Strictly never cache /api/* (including /api/auth/*) or /socket.io/* requests.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;

  // Bounded LRU cache for verified Cloudinary TTS audio & low-res hazard thumbnails.
  if (isCacheableMediaRequest(req, url)) {
    e.respondWith(
      caches.open(MEDIA_CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (isCacheableMediaResponse(res)) {
          await putWithLru(c, req, res.clone(), MEDIA_LRU_MAX);
        }
        return res;
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.status === 200) {
            const copy = r.clone(); // clone now, before the page reads the body
            caches.open(SHELL_CACHE).then((c) => c.put('/index.html', copy));
          }
          return r;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ??
        fetch(req).then((r) => {
          if (r.status === 200) {
            const copy = r.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return r;
        }),
    ),
  );
});
