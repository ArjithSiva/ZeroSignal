/**
 * Cloudinary tier-adaptive media & cached TTS audio service (backend-only).
 * Enforces strict MIME allowlist, <= 3.5 MB hazard photo cap (under Vercel 4.5 MB limit),
 * folder namespaces (`zerosignal/alerts`, `zerosignal/tts`), and 30-day retention tag.
 */
import crypto from 'node:crypto';
import { v2 as cloudinarySdk } from 'cloudinary';
import { recordProviderError } from '../healthErrors.js';

export const ALLOWED_IMAGE_MIMES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
export const ALLOWED_AUDIO_MIMES = Object.freeze(['audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/wav', 'audio/x-wav']);
export const MAX_IMAGE_BYTES = Math.floor(3.5 * 1024 * 1024); // 3.5 MB
export const RETENTION_TAG = 'zerosignal_ttl_30d';

export class CloudinaryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'CloudinaryError';
    this.code = code;
  }
}

/**
 * Pure helper to generate tier-adaptive image URLs from a Cloudinary public_id.
 * Returns `null` on audio / text / cached tiers or when Survival Mode is active.
 */
export function buildTierImageUrl(publicId, tier, { survivalMode = false, cloudName = '' } = {}) {
  if (!publicId || survivalMode) return null;
  const norm = String(tier || '').toUpperCase();
  if (norm === 'AUDIO' || norm === 'TEXT' || norm === 'CACHED') return null;

  const transform = norm === '240P'
    ? 'f_auto,q_auto:low,w_360,c_limit'
    : 'f_auto,q_auto:good,w_1280,c_limit'; // 720p / 480p

  if (!cloudName) return null;
  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/image/upload/${transform}/${publicId}`;
}

export function createCloudinaryService(cfg = {}, { sdk = cloudinarySdk, cache = null } = {}) {
  const configured = Boolean(cfg.cloudName && cfg.apiKey && cfg.apiSecret);
  const retentionDays = Math.max(1, Number(cfg.retentionDays) || 30);

  if (configured && sdk?.config) {
    sdk.config({
      cloud_name: cfg.cloudName,
      api_key: cfg.apiKey,
      api_secret: cfg.apiSecret,
      secure: true,
    });
  }

  function uploadBuffer(buffer, options) {
    return new Promise((resolve, reject) => {
      const stream = sdk.uploader.upload_stream(options, (err, result) => {
        if (err) {
          recordProviderError(cache, 'cloudinary', err).catch(() => {});
          return reject(err);
        }
        return resolve(result);
      });
      stream.end(buffer);
    });
  }

  async function uploadHazardPhoto({ buffer, mimeType, alertId = '', altText = '' }) {
    if (!configured) throw new CloudinaryError('NOT_CONFIGURED', 'Cloudinary is not configured.');
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new CloudinaryError('INVALID_FILE', 'Image file is empty.');
    if (!ALLOWED_IMAGE_MIMES.includes(mimeType)) throw new CloudinaryError('INVALID_MIME', `Unsupported image type: ${mimeType}`);
    if (buffer.length > MAX_IMAGE_BYTES) throw new CloudinaryError('FILE_TOO_LARGE', 'Image exceeds the 3.5 MB upload limit.');

    const suffix = alertId ? String(alertId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) : crypto.randomBytes(6).toString('hex');
    const publicId = `zerosignal/alerts/${suffix}-${crypto.randomBytes(4).toString('hex')}`;
    const res = await uploadBuffer(buffer, {
      public_id: publicId,
      resource_type: 'image',
      tags: [RETENTION_TAG],
      context: altText ? { alt: String(altText).slice(0, 200) } : undefined,
      overwrite: false,
    });
    return {
      publicId: res.public_id,
      resourceType: 'image',
      kind: 'hazard_photo',
      bytes: res.bytes ?? buffer.length,
      width: res.width ?? null,
      height: res.height ?? null,
      mimeType,
      altText: String(altText || '').slice(0, 240),
      previewUrl: buildTierImageUrl(res.public_id, '720p', { cloudName: cfg.cloudName }),
      lowResUrl: buildTierImageUrl(res.public_id, '240p', { cloudName: cfg.cloudName }),
    };
  }

  async function uploadTtsAudio({ buffer, hashKey, lang = 'en' }) {
    if (!configured) throw new CloudinaryError('NOT_CONFIGURED', 'Cloudinary is not configured.');
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new CloudinaryError('INVALID_FILE', 'Audio buffer is empty.');
    const safeHash = String(hashKey || crypto.randomBytes(8).toString('hex')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    const safeLang = String(lang || 'en').replace(/[^a-z]/gi, '').slice(0, 5);
    const publicId = `zerosignal/tts/${safeLang}-${safeHash}`;
    const res = await uploadBuffer(buffer, {
      public_id: publicId,
      resource_type: 'video', // Cloudinary stores audio under `video`
      format: 'mp3',
      quality: 'auto:eco',
      tags: [RETENTION_TAG],
      overwrite: true,
    });
    return {
      publicId: res.public_id,
      resourceType: 'video',
      kind: 'tts_audio',
      audioUrl: res.secure_url,
      bytes: res.bytes ?? buffer.length,
      mimeType: 'audio/mpeg',
    };
  }

  async function deleteAsset(publicId, resourceType = 'image') {
    if (!configured) return { deleted: false, reason: 'not_configured' };
    try {
      const res = await sdk.uploader.destroy(publicId, { resource_type: resourceType });
      const ok = res?.result === 'ok' || res?.result === 'not found';
      return { deleted: ok, result: res?.result ?? 'unknown' };
    } catch (err) {
      if (/not found/i.test(err?.message || '')) return { deleted: true, result: 'not found' };
      await recordProviderError(cache, 'cloudinary', err);
      throw err;
    }
  }

  return {
    configured,
    cloudName: cfg.cloudName || '',
    retentionDays,
    buildTierImageUrl: (publicId, tier, opts = {}) =>
      buildTierImageUrl(publicId, tier, { ...opts, cloudName: cfg.cloudName || '' }),
    uploadHazardPhoto,
    uploadTtsAudio,
    deleteAsset,
  };
}
