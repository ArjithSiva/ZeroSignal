/**
 * Resend HTTPS email sender (no SDK dependency, serverless-safe).
 * Handles sandbox sender (resend.dev) 403 recipient restrictions gracefully
 * without crashing auth/invite/reset workflows.
 */
import crypto from 'node:crypto';
import { recordProviderError } from '../healthErrors.js';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export async function sendViaResend({ apiKey, from, to, subject, text, html, idempotencyKey }, { fetchImpl = fetch, log = console.warn, cache = null } = {}) {
  if (!apiKey) {
    log(`[mail:resend] MAIL_API_KEY not set — message to ${to} logged only.\n   subject: ${subject}\n${text.split('\n').map((l) => `   ${l}`).join('\n')}`);
    return { delivered: false, provider: 'resend', sandboxBlocked: false, note: 'MAIL_API_KEY missing; logged server-side.' };
  }

  const key = idempotencyKey || crypto.createHash('sha256').update(`${to}|${subject}|${text.slice(0, 120)}`).digest('hex').slice(0, 32);

  try {
    const res = await fetchImpl(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(to) ? to : [to],
        subject,
        text,
        ...(html ? { html } : {}),
      }),
    });

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      return { delivered: true, provider: 'resend', id: data.id ?? null, sandboxBlocked: false };
    }

    const errBody = await res.json().catch(() => ({}));
    const message = errBody?.message || `HTTP ${res.status}`;
    const isSandboxRestriction = res.status === 403 && /resend\.dev|verify a domain|only send.*to your own/i.test(message);

    if (isSandboxRestriction) {
      log(`[mail:resend] Sandbox restriction (403) for ${to} — link logged server-side only.\n   subject: ${subject}\n${text.split('\n').map((l) => `   ${l}`).join('\n')}`);
      return {
        delivered: false,
        provider: 'resend',
        sandboxBlocked: true,
        note: 'Email blocked by Resend sandbox sender (resend.dev). Share the one-time setup link manually or verify a sending domain.',
      };
    }

    log(`[mail:resend] Delivery failed (${res.status}) for ${to}: ${message}`);
    await recordProviderError(cache, 'mail', `Resend HTTP ${res.status}: ${message}`);
    return {
      delivered: false,
      provider: 'resend',
      sandboxBlocked: false,
      note: `Resend rejected message (${res.status}).`,
    };
  } catch (err) {
    log(`[mail:resend] Network error for ${to}: ${err.message}`);
    await recordProviderError(cache, 'mail', err);
    return {
      delivered: false,
      provider: 'resend',
      sandboxBlocked: false,
      note: 'Resend request failed due to a network error.',
    };
  }
}
