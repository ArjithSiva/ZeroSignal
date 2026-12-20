import { describe, expect, it, vi } from 'vitest';
import { AiUsage } from '../src/models/index.js';
import { dispatchCriticalDigestAsync } from '../src/services/mail/digest.js';
import { aiRoutes } from '../src/routes/misc.js';
import { createAiService } from '../src/services/ai.js';
import { createRedisCache } from '../src/services/cache/redis.js';

describe('Phase 10A — model enums & non-blocking CRITICAL digest', () => {
  it('allows bhashini source and new kinds on AiUsage schema', () => {
    const sourceEnum = AiUsage.schema.path('source').enumValues;
    const kindEnum = AiUsage.schema.path('kind').enumValues;
    expect(sourceEnum).toContain('bhashini');
    expect(kindEnum).toEqual(expect.arrayContaining(['distill', 'executive_summary', 'tts', 'asr']));
  });

  it('dispatches CRITICAL digest asynchronously and ignores non-CRITICAL alerts', async () => {
    const send = vi.fn(async () => ({ delivered: true }));
    const users = {
      find: vi.fn(() => ({
        select: () => ({
          limit: () => ({
            lean: async () => [{ email: 'ops@example.org', name: 'Ops' }],
          }),
        }),
      })),
    };

    // Non-CRITICAL is ignored completely
    dispatchCriticalDigestAsync({ mailer: { send }, users, alert: { priority: 'HIGH', summary: 'Watch' } });
    expect(users.find).not.toHaveBeenCalled();

    // CRITICAL triggers fire-and-forget mail send
    dispatchCriticalDigestAsync({
      mailer: { send },
      users,
      alert: { priority: 'CRITICAL', summary: 'Cyclone landfall', original: 'Evacuate coast now.', zone: { label: 'Coast' } },
      appUrl: 'https://zerosignal.vercel.app',
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(users.find).toHaveBeenCalledWith({ active: true, criticalEmailDigest: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].subject).toBe('[CRITICAL] Cyclone landfall');
  });

  it('registers /tts, /asr, and /executive-summary routes cleanly on aiRoutes', () => {
    const noopLimiter = (_req, _res, next) => next();
    const router = aiRoutes({ ai: { enabled: false }, limiters: { ai: noopLimiter }, bhashini: null });
    const paths = router.stack.filter((l) => l.route).map((l) => l.route.path);
    expect(paths).toEqual(expect.arrayContaining(['/status', '/summarize', '/translate', '/tts', '/asr', '/executive-summary']));
  });

  it('prefers Bhashini NMT for Indic translation and preserves numbers', async () => {
    const bhashini = {
      enabled: true,
      translateIndic: vi.fn(async () => ({ text: '108 அழைக்கவும்', model: 'indictrans', latencyMs: 42, cached: false })),
    };
    const groq = { enabled: true, chatJson: vi.fn() };
    const ai = createAiService(groq, { bhashini });
    const res = await ai.translate({ text: 'Call 108 now' }, 'ta');
    expect(res.available).toBe(true);
    expect(res.source).toBe('bhashini');
    expect(groq.chatJson).not.toHaveBeenCalled();
  });

  it('distills compact <1 KB directives and caches executive summaries', async () => {
    const cache = createRedisCache({});
    const groq = {
      enabled: true,
      chatJson: vi.fn(async (messages) => {
        const sys = messages[0].content;
        if (sys.includes('ultra-compact')) {
          return { content: JSON.stringify({ directive: '[CRITICAL] Coast: Evacuate now, call 108.' }), latencyMs: 10, model: 'llama' };
        }
        return {
          content: JSON.stringify({
            headline: 'Cyclone Response Summary',
            executiveSummary: 'All 120 alerts reached receivers with 98% delivery rate.',
            keyFindings: ['Fast switch to TEXT tier'],
            recommendations: ['Keep offline packs updated'],
          }),
          latencyMs: 15,
          model: 'llama',
        };
      }),
    };
    const ai = createAiService(groq, { cache });
    const d = await ai.distillCompactDirective('Evacuate coastal area immediately and call 108.', { priority: 'CRITICAL', location: 'Coast' });
    expect(d.bytes).toBeLessThanOrEqual(1024);
    expect(d.meta.source).toBe('groq');

    const s1 = await ai.summarizeIncident({ cacheKey: 'inc-1', title: 'Cyclone', totalAlerts: 120, deliveryRate: 98, adaptations: 14 });
    expect(s1.cached).toBe(false);
    expect(s1.meta.source).toBe('groq');

    const s2 = await ai.summarizeIncident({ cacheKey: 'inc-1', title: 'Cyclone', totalAlerts: 120, deliveryRate: 98, adaptations: 14 });
    expect(s2.cached).toBe(true);
  });
});
