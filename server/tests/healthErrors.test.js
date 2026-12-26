import { describe, expect, it } from 'vitest';
import {
  HEALTH_ERROR_PROVIDERS,
  readProviderError,
  recordProviderError,
  sanitizeProviderError,
} from '../src/services/healthErrors.js';
import { createBhashiniClient } from '../src/services/bhashini.js';
import { createCloudinaryService } from '../src/services/media/cloudinary.js';
import { sendViaResend } from '../src/services/mail/resend.js';
import { createLivekitProvider } from '../src/services/media/livekit.js';

function memoryCache() {
  const store = new Map();
  return {
    store,
    setJson: async (k, v) => { store.set(k, v); },
    getJson: async (k) => store.get(k) ?? null,
  };
}

describe('healthErrors helper & provider last-error tracking', () => {
  it('sanitizes bearer tokens, API keys, query secrets, and emails', () => {
    const raw = 'Failed Bearer abc.def.ghi key=SECRET123 gsk_1234567890abcdef re_9999999999 mail to ops@example.com?token=XYZ';
    const out = sanitizeProviderError(raw);
    expect(out).not.toContain('abc.def.ghi');
    expect(out).not.toContain('SECRET123');
    expect(out).not.toContain('gsk_1234567890abcdef');
    expect(out).not.toContain('re_9999999999');
    expect(out).not.toContain('ops@example.com');
    expect(out).not.toContain('token=XYZ');
    expect(out).toContain('[redacted]');
    expect(out).toContain('[redacted-email]');
  });

  it('tracks all expected health providers', () => {
    expect(HEALTH_ERROR_PROVIDERS).toEqual(['groq', 'gemini', 'bhashini', 'cloudinary', 'mail', 'livekit']);
  });

  it('records and reads provider errors from cache', async () => {
    const cache = memoryCache();
    await recordProviderError(cache, 'bhashini', new Error('ULCA 502'));
    const entry = await readProviderError(cache, 'bhashini');
    expect(entry?.error).toContain('ULCA 502');
    expect(typeof entry?.at).toBe('number');
  });

  it('records Bhashini discovery failure', async () => {
    const cache = memoryCache();
    const client = createBhashiniClient(
      { userId: 'u', apiKey: 'k' },
      { cache, fetchImpl: async () => new Response('boom', { status: 503 }) },
    );
    await expect(client.translateIndic({ text: 'Hello', sourceLang: 'en', targetLang: 'ta' })).rejects.toThrow();
    const entry = await readProviderError(cache, 'bhashini');
    expect(entry?.error).toContain('503');
  });

  it('records Cloudinary delete failure', async () => {
    const cache = memoryCache();
    const sdk = {
      config: () => {},
      uploader: {
        upload_stream: () => {},
        destroy: async () => { throw new Error('cloudinary network down'); },
      },
    };
    const svc = createCloudinaryService({ cloudName: 'c', apiKey: 'k', apiSecret: 's' }, { sdk, cache });
    await expect(svc.deleteAsset('zerosignal/alerts/test')).rejects.toThrow();
    const entry = await readProviderError(cache, 'cloudinary');
    expect(entry?.error).toContain('cloudinary network down');
  });

  it('records Resend delivery failure without leaking recipient email', async () => {
    const cache = memoryCache();
    const out = await sendViaResend(
      { apiKey: 're_secret123456', from: 'ZeroSignal <hi@example.com>', to: 'alice@example.com', subject: 'Test', text: 'Body' },
      { cache, log: () => {}, fetchImpl: async () => new Response(JSON.stringify({ message: 'Invalid API key re_secret123456' }), { status: 401 }) },
    );
    expect(out.delivered).toBe(false);
    const entry = await readProviderError(cache, 'mail');
    expect(entry?.error).toContain('401');
    expect(entry?.error).not.toContain('re_secret123456');
  });

  it('records LiveKit probe failure', async () => {
    const cache = memoryCache();
    class FakeRoomService {
      async listRooms() { throw new Error('livekit unreachable'); }
    }
    const lk = createLivekitProvider(
      { url: 'wss://lk.example.com', apiKey: 'k', apiSecret: 's', tokenTtlSec: 60 },
      { AccessToken: class {}, RoomServiceClient: FakeRoomService },
      { cache },
    );
    const probe = await lk.probe();
    expect(probe.status).toBe('down');
    const entry = await readProviderError(cache, 'livekit');
    expect(entry?.error).toContain('livekit unreachable');
  });
});
