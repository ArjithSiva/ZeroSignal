import { describe, expect, it, vi } from 'vitest';
import { createBhashiniClient, BhashiniError } from '../src/services/bhashini.js';
import { createRedisCache } from '../src/services/cache/redis.js';
import { collectHealth } from '../src/routes/admin.js';
import { loadConfig } from '../src/config/env.js';

describe('Bhashini client (ULCA discovery + Dhruva inference)', () => {
  it('fails fast with NO_KEY when credentials are missing', async () => {
    const client = createBhashiniClient({});
    expect(client.enabled).toBe(false);
    await expect(client.translateIndic({ text: 'Evacuate now', sourceLang: 'en', targetLang: 'ta' }))
      .rejects.toBeInstanceOf(BhashiniError);
  });

  it('discovers dynamic callbackUrl/inferenceApiKey and caches NMT results', async () => {
    const cache = createRedisCache({});
    const fetchImpl = vi.fn(async (url) => {
      if (url.includes('getModelsPipeline')) {
        return {
          ok: true,
          json: async () => ({
            pipelineInferenceAPIEndPoint: {
              callbackUrl: 'https://dynamic-dhruva.example.gov.in/inference',
              inferenceApiKey: { name: 'Authorization', value: 'dhruva_tok_123' },
            },
            pipelineResponseConfig: [{ config: [{ serviceId: 'ai4bharat/indictrans-v2' }] }],
          }),
        };
      }
      if (url === 'https://dynamic-dhruva.example.gov.in/inference') {
        return {
          ok: true,
          json: async () => ({
            pipelineResponse: [{ output: [{ target: 'உடனே வெளியேறவும் 108' }] }],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const client = createBhashiniClient({ userId: 'uid', apiKey: 'ukey' }, { cache, fetchImpl });
    const first = await client.translateIndic({ text: 'Evacuate now 108', sourceLang: 'en', targetLang: 'ta' });
    expect(first.text).toBe('உடனே வெளியேறவும் 108');
    expect(first.source).toBe('bhashini');
    expect(first.cached).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    // Second call hits Redis/memory cache (no additional network requests)
    const second = await client.translateIndic({ text: 'Evacuate now 108', sourceLang: 'en', targetLang: 'ta' });
    expect(second.cached).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('returns clean Phase 11-ready TTS contract and caches audio', async () => {
    const cache = createRedisCache({});
    const fetchImpl = vi.fn(async (url) => {
      if (url.includes('getModelsPipeline')) {
        return {
          ok: true,
          json: async () => ({
            pipelineInferenceAPIEndPoint: {
              callbackUrl: 'https://dhruva.example.gov.in/inference',
              inferenceApiKey: { name: 'Authorization', value: 'tok' },
            },
            pipelineResponseConfig: [{ config: [{ serviceId: 'ai4bharat/indic-tts' }] }],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          pipelineResponse: [{ audio: [{ audioContent: 'UklGRg==' }] }],
        }),
      };
    });

    const client = createBhashiniClient({ userId: 'uid', apiKey: 'ukey' }, { cache, fetchImpl });
    const tts = await client.synthesizeSpeech({ text: 'Safe shelter ahead', lang: 'hi' });
    expect(tts.audioBase64).toBe('UklGRg==');
    expect(tts.audioUrl).toBeNull();
    expect(tts.mimeType).toBe('audio/wav');
    expect(tts.provider).toBe('bhashini');
    expect(tts.cached).toBe(false);

    const tts2 = await client.synthesizeSpeech({ text: 'Safe shelter ahead', lang: 'hi' });
    expect(tts2.cached).toBe(true);
  });

  it('surfaces bhashini config cleanly in collectHealth()', async () => {
    const config = loadConfig({ NODE_ENV: 'development', BHASHINI_USER_ID: 'u', BHASHINI_API_KEY: 'k' });
    expect(config.bhashini.configured).toBe(true);
    expect(config.bhashini.pipelineId).toBe('64392f96daac500b55c543cd');
    const health = await collectHealth({
      config,
      ai: { enabled: false },
      realtime: { stats: () => ({ sockets: 0, receivers: 0 }) },
      startedAt: Date.now() - 1000,
    });
    expect(health.redis).toBeDefined();
    expect(health.mail).toBeDefined();
  });
});
