/* ZeroSignal service worker (v2).
 * - Prompt-based updates: does NOT call skipWaiting() automatically; waits for { type: 'SKIP_WAITING' }.
 * - App shell: cache-first for static assets, network-first for navigations (offline falls back to cached shell).
 * - Public key: stale-while-revalidate in a separate runtime cache, so signature checks work offline.
 * - Logout safety: { type: 'PURGE_RUNTIME' } deletes the runtime cache without breaking the offline shell.
 * - Every other /api and /socket.io request is NEVER cached.
 */
const SHELL_CACHE = 'zerosignal-shell-v2';
const RUNTIME_CACHE = 'zerosignal-runtime-v2';
const KEEP_CACHES = new Set([SHELL_CACHE, RUNTIME_CACHE]);
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/manifest-light.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png'];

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
      caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('zerosignal-runtime')).map((k) => caches.delete(k)))),
    );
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
            if (r.ok) c.put(req, r.clone());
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
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) caches.open(SHELL_CACHE).then((c) => c.put('/index.html', r.clone()));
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
          if (r.ok) caches.open(SHELL_CACHE).then((c) => c.put(req, r.clone()));
          return r;
        }),
    ),
  );
});
