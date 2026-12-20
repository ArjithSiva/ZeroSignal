import request from 'supertest';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { Broadcast, EmergencyMessage } from '../src/models/index.js';
import { createEmergencyMessage } from '../src/services/messages.js';
import * as realtimeBusMod from '../src/services/realtimeBus.js';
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

  it('createEmergencyMessage() publishes { alert: wire } when io is null and still succeeds if bus rejects', async () => {
    const broadcastId = '507f1f77bcf86cd799439011';
    vi.spyOn(Broadcast, 'findById').mockReturnValue({ lean: async () => ({ _id: broadcastId, status: 'LIVE' }) });
    vi.spyOn(EmergencyMessage, 'find').mockReturnValue({ lean: async () => [] });
    vi.spyOn(EmergencyMessage, 'create').mockImplementation(async (doc) => ({
      ...doc,
      toObject: () => doc,
    }));

    const ai = { translate: async () => ({ available: false, reason: 'off' }) };
    const signer = { signMessage: () => ({ en: { payload: { h: 'Test' }, signature: 'sig', bytes: 64 } }) };
    const realtime = { dispatchMessage: vi.fn(async () => ({ targeted: 0, receivers: 0, notTargeted: 0 })) };

    const out1 = await createEmergencyMessage({
      input: {
        broadcastId,
        original: 'Coastal evacuation notice for sector 4.',
        summary: 'Evacuate sector 4',
        recommendedAction: 'Move inland',
        priority: 'CRITICAL',
        category: 'FLOOD',
      },
      user: { id: '507f1f77bcf86cd799439099' },
      ai,
      signer,
      realtime,
    });
    expect(out1.message.summary).toBe('Evacuate sector 4');
    const bus = await readRealtimeEventsSince('', 50);
    expect(bus.events.some((e) => e.event === 'alert:received' && e.payload?.alert?.id)).toBe(true);

    vi.spyOn(realtimeBusMod, 'publishRealtimeEvent').mockRejectedValueOnce(new Error('upstash down'));
    const out2 = await createEmergencyMessage({
      input: {
        broadcastId,
        original: 'Secondary flood warning for sector 5.',
        summary: 'Flood warning sector 5',
        recommendedAction: 'Stay indoors',
        priority: 'HIGH',
        category: 'FLOOD',
      },
      user: { id: '507f1f77bcf86cd799439099' },
      ai,
      signer,
      realtime,
    });
    expect(out2.message.summary).toBe('Flood warning sector 5');
    vi.restoreAllMocks();
  });
});
