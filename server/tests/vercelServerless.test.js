import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { connectMongoCached, resetMongoCacheForTests } from '../src/db.js';
import {
  getServerlessApp,
  isHlsDisabledOnServerless,
  resetServerlessAppForTests,
} from '../src/serverless.js';

describe('Phase 14A: Vercel serverless foundation', () => {
  beforeEach(() => {
    resetMongoCacheForTests();
    resetServerlessAppForTests();
  });

  it('exports an Express app without calling listen() and enables trust proxy', () => {
    const app = getServerlessApp({ env: { VERCEL: '1' } });
    expect(typeof app).toBe('function');
    expect(app.get('trust proxy')).toBe(1);
  });

  it('reuses a single in-flight Mongoose connection promise and resets on failure', async () => {
    let calls = 0;
    const connectFn = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error('transient network error');
      return { ok: true };
    });

    await expect(
      connectMongoCached({
        uri: 'mongodb://example/zerosignal',
        dbName: 'zerosignal',
        connectFn,
        readyStateFn: () => 0,
      }),
    ).rejects.toThrow('transient network error');

    const [a, b] = await Promise.all([
      connectMongoCached({
        uri: 'mongodb://example/zerosignal',
        dbName: 'zerosignal',
        connectFn,
        readyStateFn: () => 0,
      }),
      connectMongoCached({
        uri: 'mongodb://example/zerosignal',
        dbName: 'zerosignal',
        connectFn,
        readyStateFn: () => 0,
      }),
    ]);

    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(connectFn).toHaveBeenCalledTimes(2); // 1 failed + 1 shared retry
  });

  it('disables local FFmpeg HLS when VERCEL=1', () => {
    expect(isHlsDisabledOnServerless({ VERCEL: '1' })).toBe(true);
    expect(isHlsDisabledOnServerless({ SERVERLESS: '1' })).toBe(true);
    expect(isHlsDisabledOnServerless({})).toBe(false);
  });

  it('configures root vercel.json with /api/* before SPA fallback and daily cleanup cron', () => {
    const raw = fs.readFileSync(path.resolve(import.meta.dirname, '../../vercel.json'), 'utf8');
    const cfg = JSON.parse(raw);

    expect(cfg.outputDirectory).toBe('client/dist');
    expect(cfg.rewrites[0].source).toBe('/api/:path*');
    expect(cfg.rewrites[0].destination).toBe('/api/index.js');
    expect(cfg.rewrites[1].destination).toBe('/index.html');
    expect(cfg.crons).toEqual([
      { path: '/api/cron/cleanup-media', schedule: '0 3 * * *' },
    ]);
    const swHeader = cfg.headers.find((h) => h.source === '/sw.js');
    expect(swHeader?.headers.some((x) => x.key === 'Cache-Control' && x.value.includes('no-store'))).toBe(true);
  });
});
