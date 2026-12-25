import { describe, expect, it, vi } from 'vitest';
import { createReceiverSim } from '../src/lib/serverlessSim.js';

describe('serverless receiver simulation', () => {
  it('uses the labelled SMS path for a CRITICAL alert while offline', () => {
    const dispatch = vi.fn();
    const sim = createReceiverSim({ receiverId: 'r1', broadcastId: 'b1', name: 'A', language: 'en' }, dispatch);
    const offline = { bandwidthKbps: 0, latencyMs: 0, packetLoss: 100, jitterMs: 0, stability: 0, online: false };
    for (let i = 0; i < 5; i += 1) sim.update({ metrics: offline, simulated: true });
    dispatch.mockClear();
    sim.deliver({ alert: { id: 'a1', priority: 'CRITICAL' } });
    expect(dispatch.mock.calls.map(([e]) => e)).toEqual(['mesh:relay', 'sms:simulated']);
  });
});
