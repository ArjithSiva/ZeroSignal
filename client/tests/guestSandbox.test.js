import { describe, expect, it } from 'vitest';
import {
  SANDBOX_PRESETS,
  buildCycloneCompactAlert,
  createEphemeralSigner,
  createInitialReceivers,
  stepReceiver,
} from '../src/lib/guestSandbox.js';

describe('guestSandbox', () => {
  it('initializes four receivers at distinct adaptive tiers', () => {
    const list = createInitialReceivers(1000);
    expect(list).toHaveLength(4);
    const byId = Object.fromEntries(list.map((r) => [r.id, r.engine.tier]));
    expect(byId.A).toBe('720p');
    expect(byId.B).toBe('480p');
    expect(byId.C).toBe('TEXT');
    expect(byId.D).toBe('480p');
  });

  it('steps receiver B down when degraded and receiver C to CACHED offline', () => {
    const list = createInitialReceivers(1000);
    const b = list.find((r) => r.id === 'B');
    const c = list.find((r) => r.id === 'C');

    let curB = b;
    for (let i = 0; i < 4; i += 1) {
      curB = stepReceiver(curB, SANDBOX_PRESETS.DEGRADING, { now: 2000 + i * 1000 });
    }
    expect(['240p', 'AUDIO', 'TEXT']).toContain(curB.engine.tier);

    const offlineC = stepReceiver(c, SANDBOX_PRESETS.OFFLINE, { now: 2000 });
    expect(offlineC.engine.tier).toBe('CACHED');
  });

  it('builds a compact cyclone alert under 1 KB', () => {
    const built = buildCycloneCompactAlert(1_700_000_000_000);
    expect(built.size.fits).toBe(true);
    expect(built.size.bytes).toBeLessThanOrEqual(1024);
    expect(built.payload.p).toBe('C');
  });

  it('signs, verifies, and rejects a tampered payload with Ed25519 (when supported)', async () => {
    const signer = await createEphemeralSigner();
    if (!signer.supported) return;
    const { payload } = buildCycloneCompactAlert(1_700_000_000_000);
    const sig = await signer.sign(payload);
    expect(sig).toBeTruthy();
    expect(await signer.verify(payload, sig)).toBe('verified');
    expect(await signer.verify({ ...payload, h: 'ALL CLEAR' }, sig)).toBe('rejected');
  });
});
