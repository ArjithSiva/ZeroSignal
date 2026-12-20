import request from 'supertest';
import { describe, it, expect, beforeEach } from 'vitest';
import { createApp } from '../src/app.js';
import {
  createRealtimeBus,
  getDefaultRealtimeBus,
  publishRealtimeEvent,
  readRealtimeEventsSince,
} from '../src/services/realtimeBus.js';

describe('Phase 14B: Realtime Bus & SSE/Poll endpoint', () => {
  beforeEach(() => {
    getDefaultRealtimeBus().clearMemoryForTests();
  });

  it('publishes events and reads lossless catch-up slices by cursor', async () => {
    const bus = createRealtimeBus();
    const e1 = await publishRealtimeEvent('alert:received', { id: 'a1', priority: 'HIGH' }, bus);
    const e2 = await publishRealtimeEvent('alert:received', { id: 'a2', priority: 'CRITICAL' }, bus);

    const all = await readRealtimeEventsSince('', 50, bus);
    expect(all.events).toHaveLength(2);
    expect(all.nextCursor).toBe(e2.id);

    const afterFirst = await readRealtimeEventsSince(e1.id, 50, bus);
    expect(afterFirst.events).toHaveLength(1);
    expect(afterFirst.events[0].payload.id).toBe('a2');
  });

  it('serves JSON cursor-poll mode and bounded SSE framing on /api/realtime/events', async () => {
    const app = createApp({
      ai: { enabled: false },
      signer: { algorithm: 'Ed25519', publicKeyB64: '', verify: () => false },
      realtime: { dispatchMessage: async () => ({}) },
      cloudinary: { configured: false },
    });

    const first = await publishRealtimeEvent('alert:received', { id: 'msg-1', priority: 'CRITICAL' });
    await publishRealtimeEvent('alert:received', { id: 'msg-2', priority: 'NORMAL' });

    const pollRes = await request(app).get(`/api/realtime/events?mode=poll&since=${encodeURIComponent(first.id)}`);
    expect(pollRes.status).toBe(200);
    expect(pollRes.body.events).toHaveLength(1);
    expect(pollRes.body.events[0].payload.id).toBe('msg-2');

    const sseRes = await request(app)
      .get('/api/realtime/events?holdMs=20')
      .set('Last-Event-ID', first.id);
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers['content-type']).toMatch(/text\/event-stream/);
    expect(sseRes.headers['cache-control']).toContain('no-transform');
    expect(sseRes.headers['x-accel-buffering']).toBe('no');
    expect(sseRes.text).toContain('retry: 3000');
    expect(sseRes.text).toContain('event: alert:received');
    expect(sseRes.text).toContain('"id":"msg-2"');
    expect(sseRes.text).not.toContain('"id":"msg-1"');
  });
});
