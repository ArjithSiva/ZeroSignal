import { io } from 'socket.io-client';
import { SOCKET_URL, refreshSession, tokenStore } from './api.js';
import { createSseRealtimeAdapter, shouldUseSseTransport } from './realtimeAdapter.js';

let socket = null;

/** Lightweight pub/sub for Socket.IO connection state so UI can show "Waking real-time relay…" without forcing a socket open. */
export const socketEvents = new EventTarget();
const emitStatus = (state, detail = {}) => {
  socketEvents.dispatchEvent(new CustomEvent('status', { detail: { state, ...detail } }));
};

const options = () => ({
  // A function, so every (re)connect presents the CURRENT access token: tokens rotate every few minutes
  // and the socket must never be torn down just because the token changed.
  auth: (cb) => cb({ token: tokenStore.get() }),
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 8000,
  timeout: 12_000,
});

/** If the handshake was refused because the token expired while the tab slept, refresh and try again. */
function heal(s) {
  s.on('connect', () => emitStatus('connected'));
  s.on('disconnect', (reason) => {
    if (reason !== 'io client disconnect') emitStatus('reconnecting', { reason });
    else emitStatus('idle');
  });
  s.io?.on?.('reconnect_attempt', (attempt) => emitStatus('reconnecting', { attempt }));
  s.on('connect_error', async (err) => {
    if (err?.message !== 'UNAUTHORIZED') {
      emitStatus('reconnecting', { error: err?.message ?? 'connect_error' });
      return;
    }
    try {
      await refreshSession();
      s.connect();
    } catch {
      /* session is really gone; the AuthProvider will sign the user out */
    }
  });
  return s;
}

/**
 * Lightweight Socket.IO-compatible shim backed by `createSseRealtimeAdapter()`
 * for serverless deployments (e.g. `*.vercel.app` or `VITE_REALTIME_TRANSPORT=sse`).
 */
export function createSseSocketShim(adapterOpts = {}) {
  const listeners = new Map();
  let connected = false;
  const dispatchLocal = (event, payload) => {
    const fns = listeners.get(event);
    if (!fns) return;
    for (const fn of [...fns]) fn(payload);
  };
  const adapter = createSseRealtimeAdapter({
    ...adapterOpts,
    onEvent: (event, payload) => {
      if (event === 'alert:received') {
        dispatchLocal(event, payload?.alert ? payload : { alert: payload });
      } else {
        dispatchLocal(event, payload);
      }
    },
    onStatus: (st) => {
      emitStatus(st);
      if (st === 'connected' && !connected) {
        connected = true;
        dispatchLocal('connect');
      }
    },
  });
  adapter.start();

  const shim = {
    get connected() {
      return connected;
    },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return shim;
    },
    once(event, fn) {
      const wrap = (arg) => {
        shim.off(event, wrap);
        fn(arg);
      };
      return shim.on(event, wrap);
    },
    off(event, fn) {
      listeners.get(event)?.delete(fn);
      return shim;
    },
    emit(event, _data, cb) {
      if (typeof cb === 'function') cb({ ok: true, serverless: true, event });
      return shim;
    },
    connect() {
      adapter.start();
      return shim;
    },
    disconnect() {
      connected = false;
      adapter.close();
      return shim;
    },
    close() {
      connected = false;
      adapter.close();
      listeners.clear();
    },
  };
  return shim;
}

/** One shared Socket.IO connection per tab (or SSE shim on serverless). */
export function getSocket() {
  if (!socket) {
    emitStatus('connecting');
    socket = shouldUseSseTransport()
      ? createSseSocketShim()
      : heal(io(SOCKET_URL || undefined, options()));
  }
  return socket;
}

export function closeSocket() {
  socket?.close();
  socket = null;
  emitStatus('idle');
}

/** Promise wrapper for acked emits; rejects if the server reports { ok: false }. */
export function emitAck(s, event, data, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`No answer from server for "${event}"`)), timeoutMs);
    s.emit(event, data, (res) => {
      clearTimeout(t);
      if (res?.ok === false) {
        const e = new Error(res.error?.message ?? 'Request failed');
        e.code = res.error?.code;
        reject(e);
      } else resolve(res);
    });
  });
}

/**
 * An extra, independent connection. The Demo page runs four receivers at once; alert events carry
 * no receiver id, so each receiver needs its own socket to know which alerts are its own.
 */
export function createSocket() {
  return shouldUseSseTransport()
    ? createSseSocketShim()
    : heal(io(SOCKET_URL || undefined, options()));
}
