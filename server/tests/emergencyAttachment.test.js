import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { toWire } from '../src/services/messages.js';
import { isSafeHttpsUrl } from '../src/routes/emergency.js';
import { EmergencyMessage } from '../src/models/index.js';

describe('Step 0: attachment, isAllClear, and resolvesAlertId', () => {
  const prevCloudName = process.env.CLOUDINARY_CLOUD_NAME;

  beforeEach(() => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
  });

  afterEach(() => {
    if (prevCloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = prevCloudName;
  });

  it('persists attachment.urls, isAllClear, and resolvesAlertId in EmergencyMessage schema', () => {
    const doc = new EmergencyMessage({
      broadcastId: '507f1f77bcf86cd799439011',
      original: 'Road cleared after storm surge subsided near harbor.',
      summary: 'Harbor road open',
      priority: 'NORMAL',
      category: 'FLOOD',
      isAllClear: true,
      resolvesAlertId: '507f1f77bcf86cd799439012',
      attachment: {
        publicId: 'zerosignal/hazard_1',
        urls: {
          high: 'https://res.cloudinary.com/demo/image/upload/w_1280/hazard_1.jpg',
          low: 'https://res.cloudinary.com/demo/image/upload/w_320/hazard_1.jpg',
        },
        altText: 'Cleared harbor road',
        bytes: 42000,
        mimeType: 'image/jpeg',
      },
      sentAt: new Date('2026-12-20T00:00:00Z'),
    });

    const wire = toWire(doc, []);
    expect(wire.isAllClear).toBe(true);
    expect(wire.resolvesAlertId).toBe('507f1f77bcf86cd799439012');
    expect(wire.attachment).toMatchObject({
      publicId: 'zerosignal/hazard_1',
      urls: {
        high: 'https://res.cloudinary.com/demo/image/upload/w_1280/hazard_1.jpg',
        low: 'https://res.cloudinary.com/demo/image/upload/w_320/hazard_1.jpg',
      },
      altText: 'Cleared harbor road',
      bytes: 42000,
    });
    expect(doc.validateSync()).toBeUndefined();
  });

  it('enforces altText <= 200 chars in EmergencyMessage schema', () => {
    const doc = new EmergencyMessage({
      broadcastId: '507f1f77bcf86cd799439011',
      original: 'Valid message body for validation test.',
      summary: 'Test alert',
      priority: 'NORMAL',
      category: 'OTHER',
      attachment: {
        publicId: 'zerosignal/alt_test',
        altText: 'a'.repeat(201),
      },
      sentAt: new Date(),
    });
    const err = doc.validateSync();
    expect(err?.errors?.['attachment.altText']).toBeTruthy();
  });

  it('toWire returns safe defaults when attachment and isAllClear are absent', () => {
    const wire = toWire({
      _id: '507f1f77bcf86cd799439011',
      broadcastId: '507f1f77bcf86cd799439012',
      priority: 'HIGH',
      category: 'FLOOD',
      confidence: 0.9,
      sentAt: new Date('2026-12-20T00:00:00Z'),
      translations: {},
      signed: {},
    });
    expect(wire.isAllClear).toBe(false);
    expect(wire.resolvesAlertId).toBeNull();
    expect(wire.attachment).toBeNull();
  });

  it('isSafeHttpsUrl scopes res.cloudinary.com URLs to CLOUDINARY_CLOUD_NAME when set', () => {
    const prev = process.env.CLOUDINARY_CLOUD_NAME;
    try {
      process.env.CLOUDINARY_CLOUD_NAME = 'mycloud';
      expect(isSafeHttpsUrl('https://res.cloudinary.com/mycloud/image/upload/v1/a.jpg')).toBe(true);
      expect(isSafeHttpsUrl('https://res.cloudinary.com/othercloud/image/upload/v1/a.jpg')).toBe(false);
      expect(isSafeHttpsUrl('https://res.cloudinary.com/mycloud/../othercloud/a.jpg')).toBe(false);
      expect(isSafeHttpsUrl('https://res.cloudinary.com/mycloud/%2e%2e/othercloud/a.jpg')).toBe(false);
      expect(isSafeHttpsUrl('http://res.cloudinary.com/mycloud/image/upload/v1/a.jpg')).toBe(false);

      delete process.env.CLOUDINARY_CLOUD_NAME;
      expect(isSafeHttpsUrl('https://example.com/a.jpg')).toBe(true);
      expect(isSafeHttpsUrl('http://example.com/a.jpg')).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
      else process.env.CLOUDINARY_CLOUD_NAME = prev;
    }
  });
});
