/**
 * Client-side SSE + cursor-poll realtime adapter for serverless deployments (Vercel).
 * Local dev continues using Socket.IO; this adapter activates on `*.vercel.app` or
 * when `VITE_REALTIME_TRANSPORT=sse`.
 */
export function shouldUseSseTransport({
  hostname = typeof window !== 'undefined' ? window.location?.hostname : '',
  envTransport = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_REALTIME_TRANSPORT : '',
} = {}) {
  if (envTransport === 'sse') return true;
  if (envTransport === 'socket') return false;
  return Boolean(hostname && hostname.endsWith('.vercel.app'));
}

export function createSseRealtimeAdapter({
  url = '/api/realtime/events',
  onEvent,
  onStatus,
  EventSourceImpl = typeof globalThis.EventSource !== 'undefined' ? globalThis.EventSource : null,
  fetchImpl = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null,
  pollIntervalMs = 4000,
} = {}) {
  let closed = false;
  let cursor = '';
  let es = null;
  let pollTimer = null;
  const seenIds = new Set();

  const emitOnce = (id, event, payload) => {
    const dedupKey = id || payload?.id;
    if (dedupKey) {
      if (seenIds.has(dedupKey)) return;
      seenIds.add(dedupKey);
      if (seenIds.size > 200) {
        const oldest = seenIds.values().next().value;
        if (oldest !== undefined) seenIds.delete(oldest);
      }
    }
    if (id) cursor = id;
    onEvent?.(event, payload);
  };

  const pollOnce = async () => {
    if (closed || !fetchImpl) return;
    try {
      const sep = url.includes('?') ? '&' : '?';
      const target = `${url}${sep}mode=poll${cursor ? `&since=${encodeURIComponent(cursor)}` : ''}`;
      const res = await fetchImpl(target, { headers: { Accept: 'application/json' } });
      if (!res.ok) return;
      const data = await res.json();
      for (const ev of data.events || []) {
        emitOnce(ev.id, ev.event, ev.payload);
      }
      if (data.nextCursor) cursor = data.nextCursor;
      onStatus?.('connected');
    } catch {
      onStatus?.('reconnecting');
    }
  };

  const start = () => {
    if (closed) return;
    if (EventSourceImpl) {
      const sep = url.includes('?') ? '&' : '?';
      const target = cursor ? `${url}${sep}since=${encodeURIComponent(cursor)}` : url;
      es = new EventSourceImpl(target);
      es.onopen = () => onStatus?.('connected');
      es.onerror = () => onStatus?.('reconnecting');
      for (const eventName of ['alert:received', 'alert:superseded', 'broadcast:status']) {
        es.addEventListener(eventName, (e) => {
          try {
            const payload = JSON.parse(e.data);
            emitOnce(e.lastEventId || payload?.id, eventName, payload);
          } catch {
            /* ignore malformed event */
          }
        });
      }
      return;
    }
    pollOnce();
    pollTimer = setInterval(pollOnce, pollIntervalMs);
  };

  const close = () => {
    closed = true;
    es?.close?.();
    es = null;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  return {
    start,
    close,
    pollOnce,
    getCursor: () => cursor,
  };
}
