import { io } from 'socket.io-client';
import { SOCKET_URL, api, refreshSession, tokenStore } from './api.js';
import { createReceiverSim } from './serverlessSim.js';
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
  const anyFns = new Set();
  const dispatchLocal = (event, payload) => {
    for (const fn of anyFns) fn(event, payload);
    const fns = listeners.get(event);
    if (!fns) return;
    for (const fn of [...fns]) fn(payload);
  };
  let lost = null; // the stream closes every few seconds by design
  let sim = null;
  const adapter = createSseRealtimeAdapter({
    ...adapterOpts,
    onEvent: (event, payload) => {
      if (event === 'alert:received') {
        const wrapped = payload?.alert ? payload : { alert: payload };
        if (sim) sim.deliver(wrapped);
        else dispatchLocal(event, wrapped);
      } else {
        dispatchLocal(event, payload);
      }
    },
    onStatus: (st) => {
      clearTimeout(lost);
      if (st === 'reconnecting') lost = setTimeout(() => emitStatus(st), 12_000);
      else emitStatus(st);
      if (st === 'connected' && !connected) {
        connected = true;
        dispatchLocal('connect');
      }
    },
  });
  adapter.start();

  // Alerts sent before this receiver subscribed.
  const replay = async (broadcastId) => {
    try {
      const res = await fetch(`/api/realtime/events?mode=poll&broadcastId=${encodeURIComponent(broadcastId)}`);
      const { events = [] } = await res.json();
      for (const ev of events) {
        if (ev.event === 'alert:received' && ev.payload?.alert?.broadcastId === broadcastId) sim?.deliver(ev.payload);
      }
    } catch {
      /* the live stream still delivers new alerts */
    }
  };

  let me = null; // the receiver this page joined as
  let beat = null;
  let onBeatVis = null;
  const stopBeat = () => {
    clearInterval(beat);
    beat = null;
    if (onBeatVis) {
      document.removeEventListener('visibilitychange', onBeatVis);
      onBeatVis = null;
    }
  };
  const done = (promise, cb) => promise.then((res) => cb?.({ ok: true, ...res })).catch(() => cb?.({ ok: false, error: { message: 'Server did not accept it' } }));

  const shim = {
    serverless: true,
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
    onAny(fn) {
      anyFns.add(fn);
      return shim;
    },
    offAny(fn) {
      anyFns.delete(fn);
      return shim;
    },
    emit(event, data, cb) {
      if (event === 'receiver:leave') stopBeat();
      const fail = (message) => cb?.({ ok: false, error: { message } });
      if (event === 'receiver:join') {
        const { broadcastId, receiverId, name, language, location } = data;
        me = { broadcastId, receiverId, name, language, location };
        sim = createReceiverSim(me, dispatchLocal);
        const ping = () =>
          api
            .post('/realtime/presence', { ...me, state: sim.state() })
            .then((res) => res.data.command && dispatchLocal('network:control', { command: res.data.command }))
            .catch(() => {});
        stopBeat();
        ping();
        beat = setInterval(() => {
          if (!document.hidden) ping();
        }, 5000);
        onBeatVis = () => {
          if (!document.hidden) ping();
        };
        document.addEventListener('visibilitychange', onBeatVis);
        api
          .get(`/broadcasts/${data.broadcastId}`)
          .then((res) => {
            cb?.({ ok: true, broadcast: res.data.broadcast, receiver: null, serverTime: Date.now() });
            return replay(data.broadcastId);
          })
          .catch(() => fail('Could not join this broadcast'));
      } else if (event === 'network:update' && sim) {
        const d = sim.update(data);
        cb?.({ ok: true, tier: d.tier, mode: d.mode, changed: d.changed });
      } else if (event === 'network:control') {
        done(api.post('/realtime/control', data).then(() => ({})), cb);
      } else if (event === 'ops:join') {
        done(api.get(`/realtime/ops/${data.broadcastId}`).then((r) => r.data), cb);
      } else if ((event === 'alert:ack' || event === 'alert:response') && me) {
        done(api.post('/realtime/ack', { broadcastId: me.broadcastId, receiverId: me.receiverId, messageId: data.messageId, status: data.status ?? 'RECEIVED', ...(data.location ? { location: data.location } : {}) }).then(() => ({})), cb);
      } else if (event === 'receiver:leave' || event === 'ops:leave') {
        cb?.({ ok: true });
      } else {
        fail('Not available on this deployment yet');
      }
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
      stopBeat();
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
