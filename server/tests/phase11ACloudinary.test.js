import { describe, expect, it, vi } from 'vitest';
import {
  buildTierImageUrl,
  createCloudinaryService,
  CloudinaryError,
  MAX_IMAGE_BYTES,
} from '../src/services/media/cloudinary.js';
import { purgeExpiredCloudinaryMedia } from '../src/services/media/cleanup.js';
import { collectHealth } from '../src/routes/admin.js';
import { loadConfig } from '../src/config/env.js';

describe('Cloudinary tier-adaptive media & validation', () => {
  it('generates tier-adaptive URLs and returns null on audio/text/cached/survival', () => {
    const base = { cloudName: 'zs-cloud' };
    expect(buildTierImageUrl('zerosignal/alerts/a1', '720p', base)).toContain('f_auto,q_auto:good,w_1280,c_limit');
    expect(buildTierImageUrl('zerosignal/alerts/a1', '480p', base)).toContain('f_auto,q_auto:good,w_1280,c_limit');
    expect(buildTierImageUrl('zerosignal/alerts/a1', '240p', base)).toContain('f_auto,q_auto:low,w_360,c_limit');
    expect(buildTierImageUrl('zerosignal/alerts/a1', 'AUDIO', base)).toBeNull();
    expect(buildTierImageUrl('zerosignal/alerts/a1', 'TEXT', base)).toBeNull();
    expect(buildTierImageUrl('zerosignal/alerts/a1', 'CACHED', base)).toBeNull();
    expect(buildTierImageUrl('zerosignal/alerts/a1', '720p', { ...base, survivalMode: true })).toBeNull();
  });

  it('rejects unconfigured uploads, invalid MIME types, and files > 3.5 MB', async () => {
    const unconfigured = createCloudinaryService({});
    await expect(
      unconfigured.uploadHazardPhoto({ buffer: Buffer.from('abc'), mimeType: 'image/jpeg' }),
    ).rejects.toBeInstanceOf(CloudinaryError);

    const svc = createCloudinaryService(
      { cloudName: 'zs', apiKey: 'k', apiSecret: 's' },
      { sdk: { config: () => {}, uploader: { upload_stream: vi.fn(), destroy: vi.fn() } } },
    );
    await expect(
      svc.uploadHazardPhoto({ buffer: Buffer.from('abc'), mimeType: 'image/gif' }),
    ).rejects.toMatchObject({ code: 'INVALID_MIME' });
    await expect(
      svc.uploadHazardPhoto({ buffer: Buffer.alloc(MAX_IMAGE_BYTES + 1), mimeType: 'image/png' }),
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
  });

  it('treats Cloudinary not found as idempotently deleted', async () => {
    const svc = createCloudinaryService(
      { cloudName: 'zs', apiKey: 'k', apiSecret: 's' },
      {
        sdk: {
          config: () => {},
          uploader: {
            upload_stream: vi.fn(),
            destroy: vi.fn(async () => ({ result: 'not found' })),
          },
        },
      },
    );
    const res = await svc.deleteAsset('zerosignal/alerts/old', 'image');
    expect(res).toEqual({ deleted: true, result: 'not found' });
  });
});

describe('30-day expired media cleanup & health', () => {
  it('deletes expired assets, strips alert publicId while preserving altText, and removes MediaAsset docs', async () => {
    const expired = [
      { _id: 'm1', publicId: 'zerosignal/alerts/p1', resourceType: 'image', kind: 'hazard_photo', alertId: 'a1', bytes: 12000 },
      { _id: 'm2', publicId: 'zerosignal/tts/t1', resourceType: 'video', kind: 'tts_audio', bytes: 4000 },
    ];
    const mediaAssetModel = {
      find: vi.fn(() => ({ limit: () => ({ lean: async () => expired }) })),
      deleteOne: vi.fn(async () => ({})),
    };
    const emergencyMessageModel = { updateOne: vi.fn(async () => ({})) };
    const cloudinary = {
      configured: true,
      deleteAsset: vi.fn(async () => ({ deleted: true, result: 'ok' })),
    };

    const res = await purgeExpiredCloudinaryMedia({
      mediaAssetModel,
      emergencyMessageModel,
      cloudinary,
    });
    expect(res).toEqual({ checked: 2, deleted: 2, freedBytes: 16000, failed: 0 });
    expect(cloudinary.deleteAsset).toHaveBeenCalledWith('zerosignal/alerts/p1', 'image');
    expect(cloudinary.deleteAsset).toHaveBeenCalledWith('zerosignal/tts/t1', 'video');
    expect(emergencyMessageModel.updateOne).toHaveBeenCalledTimes(1);
    expect(mediaAssetModel.deleteOne).toHaveBeenCalledTimes(2);
  });

  it('surfaces cloudinary status in collectHealth() without forbidden wording', async () => {
    const config = loadConfig({ NODE_ENV: 'development', CLOUDINARY_CLOUD_NAME: 'zs', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's' });
    const h = await collectHealth({
      config,
      ai: { enabled: false },
      realtime: { stats: () => ({ sockets: 0, receivers: 0 }) },
      startedAt: Date.now() - 1000,
    });
    expect(h.cloudinary.configured).toBe(true);
    expect(h.cloudinary.retentionDays).toBe(30);
    expect(h.cloudinary.note).not.toMatch(/test|demo|sample|seed/i);
  });
});
