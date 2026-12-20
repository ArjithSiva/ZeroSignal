import { describe, expect, it, vi } from 'vitest';
import { enqueueAck, flushPendingAcks, listPendingAcks } from '../src/lib/offlineQueue.js';
import { getPhrasePack } from '../src/lib/phrasePacks.js';
import { decodeQrBundle, encodeQrBundle, verifyQrBundle } from '../src/lib/qrRelay.js';

function createMemoryStore() {
  const map = new Map();
  return {
    async put(entry) {
      map.set(entry.id, entry);
      return entry;
    },
    async getAll() {
      return [...map.values()];
    },
    async remove(id) {
      map.delete(id);
    },
  };
}

describe('Phase 7 resilience helpers', () => {
  it('enqueues and flushes offline acknowledgments, keeping failures queued', async () => {
    const store = createMemoryStore();
    const first = await enqueueAck({ messageId: 'm1', receiverId: 'r1', status: 'SAFE', createdAt: 100 }, store);
    const second = await enqueueAck({ messageId: 'm2', receiverId: 'r1', status: 'NEED_HELP', createdAt: 200 }, store);

    const pendingBefore = await listPendingAcks(store);
    expect(pendingBefore.map((p) => p.id)).toEqual([first.id, second.id]);

    const sendFn = vi.fn(async (entry) => {
      if (entry.messageId === 'm2') throw new Error('still offline');
    });

    const result = await flushPendingAcks({ sendFn, store });
    expect(result.flushed).toEqual([first.id]);
    expect(result.failed).toEqual([second.id]);
    expect(result.remaining).toBe(1);

    const pendingAfter = await listPendingAcks(store);
    expect(pendingAfter.map((p) => p.id)).toEqual([second.id]);
  });

  it('deduplicates concurrent flushPendingAcks calls with a single-flight guard', async () => {
    const store = createMemoryStore();
    await enqueueAck({ messageId: 'm1', receiverId: 'r1', status: 'SAFE', createdAt: 100 }, store);

    let releaseSend;
    const sendFn = vi.fn(
      () =>
        new Promise((resolve) => {
          releaseSend = resolve;
        }),
    );

    const p1 = flushPendingAcks({ sendFn, store });
    const p2 = flushPendingAcks({ sendFn, store });
    expect(p1).toBe(p2);

    // Wait a microtask so listPendingAcks resolves and sendFn starts
    await new Promise((r) => setTimeout(r, 0));
    expect(sendFn).toHaveBeenCalledTimes(1);

    releaseSend();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(r1.flushed).toHaveLength(1);
    expect(r1.remaining).toBe(0);
  });

  it('encodes, decodes, and verifies Air-Gapped QR relay bundles', async () => {
    const entry = {
      payload: { v: 1, id: 'a1', p: 'C', c: 'CYCLONE', l: 'en', h: 'Evacuate coast', a: 'Move inland' },
      signature: 'fake-sig-base64',
    };
    const encoded = encodeQrBundle(entry);
    expect(encoded.token.startsWith('ZS1:')).toBe(true);
    expect(encoded.bytes).toBeLessThan(1024);

    const decoded = decodeQrBundle(encoded.token);
    expect(decoded).toEqual(entry);

    const ok = await verifyQrBundle(encoded.token, async () => 'verified');
    expect(ok.status).toBe('verified');

    const bad = await verifyQrBundle(encoded.token, async () => 'rejected');
    expect(bad.status).toBe('rejected');

    expect(() => decodeQrBundle('NOT-ZS:abc')).toThrow(/ZS1:/);
  });

  it('returns pre-bundled emergency phrase packs in EN, TA, HI, and TE', () => {
    for (const lang of ['en', 'ta', 'hi', 'te']) {
      const pack = getPhrasePack(lang);
      expect(pack.length).toBeGreaterThanOrEqual(5);
      for (const item of pack) {
        expect(item.label.trim().length).toBeGreaterThan(2);
        expect(item.detail.trim().length).toBeGreaterThan(5);
      }
    }
    expect(getPhrasePack('fr')[0].label).toBe(getPhrasePack('en')[0].label);
  });
});
