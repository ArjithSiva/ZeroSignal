import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { adminRoutes } from '../src/routes/admin.js';
import { mediaAttachmentRoutes } from '../src/routes/misc.js';

function makeTestApp(envOverrides = {}) {
  const config = loadConfig({ NODE_ENV: 'development', ...envOverrides });
  const fakeAi = { enabled: false, analyze: vi.fn(), translate: vi.fn(), summarize: vi.fn() };
  const fakeSigner = { algorithm: 'Ed25519', publicKeyB64: 'AAAA', verify: () => true, sign: () => 'sig' };
  const fakeRealtime = { stats: () => ({ sockets: 0, connectedReceivers: 0, pendingDeliveries: 0 }), getReceivers: () => [] };
  const fakeRepos = {
    users: { list: async () => [], findById: async () => null },
    refresh: {},
    authTokens: {},
    audit: { record: async () => {}, list: async () => [] },
  };
  const fakeCloudinary = {
    configured: false,
    retentionDays: 30,
    buildTierImageUrl: () => null,
    uploadHazardPhoto: vi.fn(),
    uploadTtsAudio: vi.fn(),
    deleteAsset: vi.fn(),
  };
  return createApp({ config, ai: fakeAi, signer: fakeSigner, realtime: fakeRealtime, repos: fakeRepos, cloudinary: fakeCloudinary });
}

describe('Phase 11B — cron cleanup & admin media routes', () => {
  it('fails closed with 503 when CRON_SECRET is unset (GET & POST)', async () => {
    const app = makeTestApp({ CRON_SECRET: '' });
    const g = await request(app).get('/api/cron/cleanup-media');
    const p = await request(app).post('/api/cron/cleanup-media');
    expect(g.status).toBe(503);
    expect(p.status).toBe(503);
  });

  it('rejects missing or invalid CRON_SECRET with 401 (GET & POST)', async () => {
    const app = makeTestApp({ CRON_SECRET: 'super-secret-cron-token' });
    const g1 = await request(app).get('/api/cron/cleanup-media');
    const g2 = await request(app).get('/api/cron/cleanup-media').set('Authorization', 'Bearer wrong-token');
    const p1 = await request(app).post('/api/cron/cleanup-media').set('Authorization', 'Bearer wrong-token');
    expect(g1.status).toBe(401);
    expect(g2.status).toBe(401);
    expect(p1.status).toBe(401);
  });

  it('registers POST /media/cleanup on adminRoutes and exposes app.locals.cloudinary', () => {
    const app = makeTestApp();
    expect(app.locals.cloudinary).toBeDefined();
    const router = adminRoutes({
      config: loadConfig({}),
      ai: { enabled: false },
      realtime: { stats: () => ({}), getReceivers: () => [] },
      startedAt: Date.now(),
      limiters: { auth: (_q, _s, n) => n() },
      accounts: {},
      repos: {},
    });
    const paths = router.stack.filter((l) => l.route).map((l) => l.route.path);
    expect(paths).toContain('/media/cleanup');
  });

  it('registers POST /attachment on mediaAttachmentRoutes', () => {
    const r = mediaAttachmentRoutes({ cloudinary: null, limiters: { general: (_q, _s, n) => n() } });
    const paths = r.stack.filter((l) => l.route).map((l) => l.route.path);
    expect(paths).toContain('/attachment');
  });
});
