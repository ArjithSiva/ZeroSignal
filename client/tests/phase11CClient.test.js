import { describe, expect, it } from 'vitest';
import { selectAttachmentUrl } from '../src/lib/mediaDisplay.js';

describe('Phase 11C — tier-adaptive attachment selection', () => {
  const att = {
    publicId: 'zerosignal/alerts/p1',
    altText: 'Flood evacuation route map',
    urls: {
      high: 'https://res.cloudinary.com/demo/image/upload/w_1280/p1',
      low: 'https://res.cloudinary.com/demo/image/upload/w_360/p1',
    },
  };

  it('serves high-res on 720p/480p and low-res on 240p', () => {
    expect(selectAttachmentUrl(att, '720p', false)).toBe(att.urls.high);
    expect(selectAttachmentUrl(att, '480p', false)).toBe(att.urls.high);
    expect(selectAttachmentUrl(att, '240p', false)).toBe(att.urls.low);
  });

  it('suppresses image downloads on AUDIO, TEXT, CACHED, and Survival Mode', () => {
    expect(selectAttachmentUrl(att, 'AUDIO', false)).toBeNull();
    expect(selectAttachmentUrl(att, 'TEXT', false)).toBeNull();
    expect(selectAttachmentUrl(att, 'CACHED', false)).toBeNull();
    expect(selectAttachmentUrl(att, '720p', true)).toBeNull();
    expect(selectAttachmentUrl(null, '720p', false)).toBeNull();
  });
});
