import { describe, it, expect, vi } from 'vitest';
import { createSseRealtimeAdapter, shouldUseSseTransport } from '../src/lib/realtimeAdapter.js';
import { createSseSocketShim } from '../src/lib/socket.js';

describe('Phase 14B: Client SSE realtime adapter', () => {
  it('activates SSE on *.vercel.app or VITE_REALTIME_TRANSPORT=sse', () => {
    expect(shouldUseSseTransport({ hostname: 'zerosignal.vercel.app', envTransport: '' })).toBe(true);
    expect(shouldUseSseTransport({ hostname: 'localhost', envTransport: 'sse' })).toBe(true);
    expect(shouldUseSseTransport({ hostname: 'localhost', envTransport: '' })).toBe(false);
  });

  it('receives EventSource events, deduplicates by ID, advances cursor, and cleans up on close', () => {
    const listeners = new Map();
    const closeSpy = vi.fn();
    class FakeEventSource {
      constructor(url) {
        this.url = url;
        this.close = closeSpy;
      }
      addEventListener(ev, fn) {
        listeners.set(ev, fn);
      }
    }

    const onEvent = vi.fn();
    const adapter = createSseRealtimeAdapter({
      onEvent,
      EventSourceImpl: FakeEventSource,
    });

    adapter.start();
    const handler = listeners.get('alert:received');
    expect(handler).toBeTypeOf('function');

    handler({ lastEventId: '100-1', data: JSON.stringify({ id: 'a1', priority: 'CRITICAL' }) });
    handler({ lastEventId: '100-1', data: JSON.stringify({ id: 'a1', priority: 'CRITICAL' }) }); // duplicate

    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(adapter.getCursor()).toBe('100-1');

    adapter.close();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it('falls back to JSON cursor-poll when EventSource is unavailable', async () => {
    const onEvent = vi.fn();
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        events: [{ id: '200-1', event: 'alert:received', payload: { id: 'a2' } }],
        nextCursor: '200-1',
      }),
    }));

    const adapter = createSseRealtimeAdapter({
      onEvent,
      EventSourceImpl: null,
      fetchImpl,
      pollIntervalMs: 60_000,
    });

    await adapter.pollOnce();
    expect(onEvent).toHaveBeenCalledWith('alert:received', { id: 'a2' });
    expect(adapter.getCursor()).toBe('200-1');
    adapter.close();
  });

  it('createSseSocketShim delivers named SSE events (alert:received, alert:superseded, broadcast:status) and exposes socket surface', () => {
    const listeners = new Map();
    const closeSpy = vi.fn();
    let instance;
    class FakeEventSource {
      constructor() {
        this.close = closeSpy;
        instance = this;
      }
      addEventListener(ev, fn) {
        listeners.set(ev, fn);
      }
    }

    const shim = createSseSocketShim({ EventSourceImpl: FakeEventSource });
    const received = vi.fn();
    const superseded = vi.fn();
    const status = vi.fn();
    const onConnect = vi.fn();

    shim.on('alert:received', received);
    shim.on('alert:superseded', superseded);
    shim.on('broadcast:status', status);
    shim.once('connect', onConnect);

    instance.onopen?.();
    expect(shim.connected).toBe(true);
    expect(onConnect).toHaveBeenCalledTimes(1);

    listeners.get('alert:received')({
      lastEventId: '300-1',
      data: JSON.stringify({ alert: { id: 'a3', priority: 'CRITICAL' } }),
    });
    listeners.get('alert:superseded')({
      lastEventId: '300-2',
      data: JSON.stringify({ oldId: 'a2', newId: 'a3' }),
    });
    listeners.get('broadcast:status')({
      lastEventId: '300-3',
      data: JSON.stringify({ status: 'ENDED' }),
    });

    expect(received).toHaveBeenCalledWith({ alert: { id: 'a3', priority: 'CRITICAL' } });
    expect(superseded).toHaveBeenCalledWith({ oldId: 'a2', newId: 'a3' });
    expect(status).toHaveBeenCalledWith({ status: 'ENDED' });

    const ackCb = vi.fn();
    shim.emit('unknown:event', {}, ackCb);
    expect(ackCb).toHaveBeenCalledWith(expect.objectContaining({ ok: false })); // never claim an ack the server did not record

    shim.disconnect();
    expect(shim.connected).toBe(false);
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });
});
