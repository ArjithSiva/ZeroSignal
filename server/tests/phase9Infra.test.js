import { describe, expect, it, vi } from 'vitest';
import { createRedisCache } from '../src/services/cache/redis.js';
import { sendViaResend, renderInviteEmail, renderPasswordResetEmail, renderCriticalDigestEmail } from '../src/services/mail/index.js';
import { createMailer } from '../src/services/auth/mailer.js';
import { collectHealth } from '../src/routes/admin.js';
import { loadConfig } from '../src/config/env.js';

describe('Upstash Redis cache & bounded memory fallback', () => {
  it('stores, retrieves, deletes, and deduplicates via bounded memory fallback', async () => {
    const cache = createRedisCache({}, { maxMemoryEntries: 3 });
    expect(cache.mode).toBe('memory');
    expect(cache.configured).toBe(false);

    await cache.setJson('k1', { ok: true }, 60);
    expect(await cache.getJson('k1')).toEqual({ ok: true });

    await cache.del('k1');
    expect(await cache.getJson('k1')).toBeNull();

    // Idempotency: first claim succeeds, duplicate fails
    expect(await cache.claimAckIdempotency('rx1:alert1:SAFE', 60)).toBe(true);
    expect(await cache.claimAckIdempotency('rx1:alert1:SAFE', 60)).toBe(false);
    expect(await cache.claimAckIdempotency('rx1:alert1:NEED_HELP', 60)).toBe(true);

    // Bounded eviction: adding beyond maxMemoryEntries keeps size capped
    await cache.setJson('a', 1, 60);
    await cache.setJson('b', 2, 60);
    await cache.setJson('c', 3, 60);
    await cache.setJson('d', 4, 60);
    expect(cache._memory.size()).toBeLessThanOrEqual(3);

    const h = await cache.health();
    expect(h.status).toBe('fallback');
    expect(h.mode).toBe('memory');
  });

  it('uses provided Upstash client when configured and reports healthy ping', async () => {
    const store = new Map();
    const fakeClient = {
      get: vi.fn(async (k) => store.get(k) ?? null),
      set: vi.fn(async (k, v, opts) => {
        if (opts?.nx && store.has(k)) return null;
        store.set(k, v);
        return 'OK';
      }),
      del: vi.fn(async (k) => store.delete(k)),
      ping: vi.fn(async () => 'PONG'),
    };
    const cache = createRedisCache({ url: 'https://fake.upstash.io', token: 'tok' }, { client: fakeClient });
    expect(cache.mode).toBe('upstash');
    expect(await cache.claimAckIdempotency('m1:a1:RECEIVED', 60)).toBe(true);
    expect(await cache.claimAckIdempotency('m1:a1:RECEIVED', 60)).toBe(false);
    expect((await cache.health()).status).toBe('up');
  });
});

describe('Resend mail provider & templates', () => {
  it('sends via Resend HTTPS API with Idempotency-Key header', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: 'email_123' }),
    }));
    const res = await sendViaResend(
      { apiKey: 're_fake_key', from: 'ZeroSignal <onboarding@resend.dev>', to: 'owner@example.org', subject: 'Hi', text: 'Hello' },
      { fetchImpl, log: () => {} },
    );
    expect(res).toEqual({ delivered: true, provider: 'resend', id: 'email_123', sandboxBlocked: false });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_fake_key');
    expect(init.headers['Idempotency-Key']).toBeTruthy();
  });

  it('handles Resend 403 sandbox restriction gracefully without throwing', async () => {
    const log = vi.fn();
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 403,
      json: async () => ({ message: 'You can only send testing emails to your own email address (owner@example.org). To send emails to other recipients, please verify a domain.' }),
    }));
    const mailer = createMailer(
      { provider: 'resend', apiKey: 're_fake_key', from: 'ZeroSignal <onboarding@resend.dev>', sandbox: true },
      { fetchImpl, log },
    );
    const res = await mailer.send({ to: 'other@example.org', subject: 'Invite', text: 'https://app.example.org/setup?token=abc' });
    expect(res.delivered).toBe(false);
    expect(res.sandboxBlocked).toBe(true);
    expect(log).toHaveBeenCalled();
  });

  it('renders responsive invite, reset, and critical digest templates safely', () => {
    const invite = renderInviteEmail({ name: '<Admin>', role: 'broadcaster', inviteUrl: 'https://example.org/setup?t=1' });
    expect(invite.html).toContain('&lt;Admin&gt;');
    expect(invite.text).toContain('https://example.org/setup?t=1');

    const reset = renderPasswordResetEmail({ name: 'Alex', resetUrl: 'https://example.org/reset?t=2', expiresMinutes: 30 });
    expect(reset.subject).toMatch(/password reset/i);
    expect(reset.text).toContain('30 minutes');

    const digest = renderCriticalDigestEmail({ severity: 'CRITICAL', title: 'Cyclone Warning', body: 'Move inland.', region: 'Coast', appUrl: 'https://example.org' });
    expect(digest.subject).toBe('[CRITICAL] Cyclone Warning');
    expect(digest.html).toContain('Coast');
  });
});

describe('Phase 9 env config & collectHealth()', () => {
  it('defaults MAIL_FROM to onboarding@resend.dev when MAIL_PROVIDER=resend', () => {
    const cfg = loadConfig({ NODE_ENV: 'development', MAIL_PROVIDER: 'resend', MAIL_API_KEY: 're_key' });
    expect(cfg.mail.provider).toBe('resend');
    expect(cfg.mail.from).toBe('ZeroSignal <onboarding@resend.dev>');
    expect(cfg.mail.sandbox).toBe(true);
  });

  it('surfaces redis and mail status without forbidden wording', async () => {
    const config = loadConfig({ NODE_ENV: 'development', MAIL_PROVIDER: 'resend', MAIL_API_KEY: 're_key' });
    const cache = createRedisCache({});
    const health = await collectHealth({
      config,
      ai: { enabled: false },
      realtime: { stats: () => ({ sockets: 0, receivers: 0 }) },
      startedAt: Date.now() - 5000,
      cache,
    });
    expect(health.redis.mode).toBe('memory');
    expect(health.mail.provider).toBe('resend');
    expect(health.mail.sandbox).toBe(true);
    expect(health.mail.note).toMatch(/sandbox sender \(resend\.dev\)/i);
    expect(health.mail.note).not.toMatch(/test|demo|sample|seed/i);
    expect(health.redis.note).not.toMatch(/test|demo|sample|seed/i);
  });
});
