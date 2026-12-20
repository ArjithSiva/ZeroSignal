import { describe, expect, it } from 'vitest';
import { selectAttachmentUrl } from '../src/lib/mediaDisplay.js';

describe('Step 0: tier-adaptive attachment selection', () => {
  const attachment = {
    publicId: 'zerosignal/map_1',
    altText: 'Flooded bridge bypass route',
    bytes: 51200,
    urls: {
      high: 'https://res.cloudinary.com/demo/image/upload/w_1280/map_1.jpg',
      low: 'https://res.cloudinary.com/demo/image/upload/w_320/map_1.jpg',
    },
  };

  it('selects high-res URL on 720p and 480p', () => {
    expect(selectAttachmentUrl(attachment, '720p', false)).toBe(attachment.urls.high);
    expect(selectAttachmentUrl(attachment, '480p', false)).toBe(attachment.urls.high);
  });

  it('selects low-res URL on 240p', () => {
    expect(selectAttachmentUrl(attachment, '240p', false)).toBe(attachment.urls.low);
  });

  it('suppresses image completely on AUDIO, TEXT, CACHED, or Survival Mode', () => {
    expect(selectAttachmentUrl(attachment, 'AUDIO', false)).toBeNull();
    expect(selectAttachmentUrl(attachment, 'TEXT', false)).toBeNull();
    expect(selectAttachmentUrl(attachment, 'CACHED', false)).toBeNull();
    expect(selectAttachmentUrl(attachment, '720p', true)).toBeNull();
  });
});
