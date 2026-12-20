import { describe, expect, it, vi } from 'vitest';
import { AiUsage } from '../src/models/index.js';
import { dispatchCriticalDigestAsync } from '../src/services/mail/digest.js';
import { aiRoutes } from '../src/routes/misc.js';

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

  it('registers /tts and /asr routes cleanly on aiRoutes', () => {
    const noopLimiter = (_req, _res, next) => next();
    const router = aiRoutes({ ai: { enabled: false }, limiters: { ai: noopLimiter }, bhashini: null });
    const paths = router.stack.filter((l) => l.route).map((l) => l.route.path);
    expect(paths).toEqual(expect.arrayContaining(['/status', '/summarize', '/translate', '/tts', '/asr']));
  });
});
