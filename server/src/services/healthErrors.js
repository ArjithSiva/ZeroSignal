/**
 * Shared last-error recorder for System Health (7-day TTL in Redis/memory cache).
 * Strictly sanitizes secrets, Bearer tokens, API keys, emails, and long payloads.
 */
export const HEALTH_ERROR_PROVIDERS = Object.freeze([
  'groq',
  'gemini',
  'bhashini',
  'cloudinary',
  'mail',
  'livekit',
]);

export const LAST_ERROR_TTL_SEC = 7 * 86_400;

export function sanitizeProviderError(err) {
  const raw = typeof err === 'string' ? err : err?.message || String(err || 'Unknown error');
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/((?:[?&]|\b)(?:key|api[_-]?key|token|secret|signature)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/\b(?:gsk|sk|re)_[A-Za-z0-9_-]{8,}\b/g, '[redacted]')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '[redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150);
}

export async function recordProviderError(cache, provider, err) {
  if (!cache?.setJson || !provider) return;
  const entry = { at: Date.now(), error: sanitizeProviderError(err) };
  await cache.setJson(`zs:lasterr:${provider}`, entry, LAST_ERROR_TTL_SEC).catch(() => {});
}

export async function readProviderError(cache, provider) {
  if (!cache?.getJson || !provider) return null;
  return (await cache.getJson(`zs:lasterr:${provider}`).catch(() => null)) ?? null;
}
