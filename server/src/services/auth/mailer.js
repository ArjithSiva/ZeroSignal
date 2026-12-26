/**
 * Pluggable mail. Providers/transports:
 *   console — prints the message (links included) to the server log. Development default.
 *   smtp    — real delivery through nodemailer (SMTP_URL).
 *   resend  — HTTPS delivery through Resend API (MAIL_API_KEY + sandbox-safe 403 handling).
 *   memory  — keeps messages in `outbox` (tests).
 */
import nodemailer from 'nodemailer';
import { sendViaResend } from '../mail/resend.js';
import { recordProviderError } from '../healthErrors.js';

export function createMailer(mail = { transport: 'console', provider: 'console', from: 'ZeroSignal <no-reply@localhost>' }, { log = console.log, fetchImpl, cache = null } = {}) {
  const provider = (mail.provider || mail.transport || 'console').toLowerCase();
  const outbox = [];
  let smtp = null;
  const getSmtp = () => (smtp ??= nodemailer.createTransport(mail.smtpUrl));

  return {
    provider,
    transport: provider,
    sandbox: Boolean(mail.sandbox),
    outbox,
    /** @param {{ to: string, subject: string, text: string, html?: string, idempotencyKey?: string }} msg */
    async send(msg) {
      const full = { from: mail.from, ...msg };
      if (provider === 'memory') {
        outbox.push(full);
        return { delivered: true, provider: 'memory', sandboxBlocked: false };
      }
      if (provider === 'resend') {
        return sendViaResend({ apiKey: mail.apiKey, ...full }, { fetchImpl, log, cache });
      }
      if (provider === 'smtp') {
        try {
          await getSmtp().sendMail(full);
          return { delivered: true, provider: 'smtp', sandboxBlocked: false };
        } catch (err) {
          await recordProviderError(cache, 'mail', err);
          throw err;
        }
      }
      log(`\n✉  [mail:console] to=${full.to}\n   subject: ${full.subject}\n${full.text.split('\n').map((l) => `   ${l}`).join('\n')}\n`);
      return { delivered: false, provider: 'console', sandboxBlocked: false, note: 'console transport: not actually sent' };
    },
  };
}
