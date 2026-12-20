/**
 * Non-blocking, fire-and-forget CRITICAL alert email digest dispatcher.
 * Bounded to at most MAX_RECIPIENTS per alert so email latency or sandbox 403s
 * never delay or break real-time Socket.IO delivery.
 */
import { renderCriticalDigestEmail } from './templates.js';

const MAX_RECIPIENTS = 50;

export function dispatchCriticalDigestAsync({ mailer, users, alert, appUrl = '', log = console.warn }) {
  if (!mailer || !users || !alert || alert.priority !== 'CRITICAL') return;
  void (async () => {
    try {
      const recipients = await users.find({ active: true, criticalEmailDigest: true })
        .select('email name')
        .limit(MAX_RECIPIENTS)
        .lean();
      if (!recipients?.length) return;
      const email = renderCriticalDigestEmail({
        severity: alert.priority,
        title: alert.summary || alert.category || 'Emergency Alert',
        body: alert.original || alert.summary || '',
        region: alert.zone?.label || '',
        appUrl,
      });
      await Promise.allSettled(
        recipients.map((u) => mailer.send({ to: u.email, ...email })),
      );
    } catch (err) {
      log(`[mail:digest] async dispatch skipped: ${err.message}`);
    }
  })();
}
