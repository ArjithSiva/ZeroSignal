/**
 * Pure helper to select the tier-adaptive attachment URL for a receiver.
 * Returns `null` on AUDIO / TEXT / CACHED tiers or when Survival Mode is enabled
 * so zero image bytes are downloaded on constrained links.
 */
export function selectAttachmentUrl(attachment, tier, survivalMode = false) {
  if (!attachment?.urls || survivalMode) return null;
  const norm = String(tier || '').toUpperCase();
  if (norm === 'AUDIO' || norm === 'TEXT' || norm === 'CACHED') return null;
  if (norm === '240P') return attachment.urls.low || null;
  return attachment.urls.high || attachment.urls.low || null;
}
