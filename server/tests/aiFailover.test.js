import { describe, expect, it, vi } from 'vitest';
import { createAiService } from '../src/services/ai.js';
import { createGeminiClient } from '../src/services/gemini.js';
import { GroqError } from '../src/services/groq.js';
import { collectHealth } from '../src/routes/admin.js';

const validAnalysisJson = JSON.stringify({
  priority: 'CRITICAL',
  category: 'CYCLONE',
  summary: 'Cyclone landfall imminent near Nagapattinam.',
  recommendedAction: 'Move to the nearest cyclone shelter now.',
  confidence: 0.94,
});

describe('multi-provider AI failover (Groq → Gemini → rules)', () => {
  it('uses Groq first and skips Gemini when Groq succeeds', async () => {
    const groq = {
      enabled: true,
      model: 'llama-3.3-70b-versatile',
      chatJson: vi.fn(async () => ({ content: validAnalysisJson, latencyMs: 120, model: 'llama-3.3-70b-versatile' })),
    };
    const gemini = {
      enabled: true,
      model: 'gemini-2.0-flash',
      chatJson: vi.fn(async () => ({ content: validAnalysisJson, latencyMs: 90, model: 'gemini-2.0-flash' })),
    };
    const ai = createAiService(groq, { gemini });
    const res = await ai.analyze('Evacuate coastal Nagapattinam immediately due to cyclone');
    expect(res.meta.source).toBe('groq');
    expect(res.meta.fallback).toBe(false);
    expect(gemini.chatJson).not.toHaveBeenCalled();
  });

  it('fails over automatically to Gemini when Groq throws', async () => {
    const groq = {
      enabled: true,
      model: 'llama-3.3-70b-versatile',
      chatJson: vi.fn(async () => {
        throw new GroqError('RATE_LIMIT', '429');
      }),
    };
    const gemini = {
      enabled: true,
      model: 'gemini-2.0-flash',
      chatJson: vi.fn(async () => ({ content: validAnalysisJson, latencyMs: 140, model: 'gemini-2.0-flash' })),
    };
    const ai = createAiService(groq, { gemini });
    const res = await ai.analyze('Evacuate coastal Nagapattinam immediately due to cyclone');
    expect(groq.chatJson).toHaveBeenCalledTimes(1);
    expect(gemini.chatJson).toHaveBeenCalledTimes(1);
    expect(res.meta.source).toBe('gemini');
    expect(res.meta.fallback).toBe(false);
    expect(res.meta.model).toBe('gemini-2.0-flash');
  });

  it('degrades to labelled rule-based fallback when both Groq and Gemini fail', async () => {
    const groq = {
      enabled: true,
      model: 'llama-3.3-70b-versatile',
      chatJson: vi.fn(async () => {
        throw new GroqError('TIMEOUT', 'timeout');
      }),
    };
    const gemini = {
      enabled: true,
      model: 'gemini-2.0-flash',
      chatJson: vi.fn(async () => {
        throw new GroqError('UNAVAILABLE', '503');
      }),
    };
    const ai = createAiService(groq, { gemini });
    const res = await ai.analyze('Evacuate immediately! Cyclone landfall in 2 hours.');
    expect(res.meta.source).toBe('fallback');
    expect(res.meta.fallback).toBe(true);
    expect(res.meta.model).toBe('keyword-rules-v1');
  });

  it('maps Gemini NO_KEY and HTTP 429 cleanly', async () => {
    const disabled = createGeminiClient({ apiKey: '', model: 'gemini-2.0-flash', timeoutMs: 2000, baseUrl: 'https://example.invalid' });
    await expect(disabled.chatJson([{ role: 'user', content: 'hi' }])).rejects.toMatchObject({ kind: 'NO_KEY' });

    const fetch429 = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) }));
    const limited = createGeminiClient({ apiKey: 'test-key', model: 'gemini-2.0-flash', timeoutMs: 2000, baseUrl: 'https://example.invalid' }, fetch429);
    await expect(limited.chatJson([{ role: 'user', content: 'hi' }])).rejects.toMatchObject({ kind: 'RATE_LIMIT' });
  });

  it('sends the Gemini API key in the x-goog-api-key header instead of the URL', async () => {
    const fetchOk = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        modelVersion: 'gemini-2.0-flash',
        candidates: [{ content: { parts: [{ text: validAnalysisJson }] } }],
      }),
    }));
    const client = createGeminiClient({ apiKey: 'secret-gemini-key', model: 'gemini-2.0-flash', timeoutMs: 2000, baseUrl: 'https://example.invalid/v1beta' }, fetchOk);
    await client.chatJson([{ role: 'user', content: 'Evacuate now' }]);

    expect(fetchOk).toHaveBeenCalledTimes(1);
    const [calledUrl, options] = fetchOk.mock.calls[0];
    expect(calledUrl).toBe('https://example.invalid/v1beta/models/gemini-2.0-flash:generateContent');
    expect(calledUrl).not.toContain('key=');
    expect(calledUrl).not.toContain('secret-gemini-key');
    expect(options.headers['x-goog-api-key']).toBe('secret-gemini-key');
  });

  it('reports gemini health status alongside groq in collectHealth()', async () => {
    const realtime = { stats: () => ({ sockets: 0, receivers: 0 }) };
    const media = { healthAsync: async () => ({ status: 'up', provider: 'simulated', note: 'Simulated player only.' }) };
    const onlyGemini = await collectHealth({
      config: { nodeEnv: 'test', groq: { apiKey: '', model: 'llama-3.3-70b-versatile' }, gemini: { apiKey: 'g-key', model: 'gemini-2.0-flash' } },
      ai: { enabled: true },
      realtime,
      startedAt: Date.now(),
      media,
    });
    expect(onlyGemini.groq.configured).toBe(false);
    expect(onlyGemini.groq.status).toBe('fallback');
    expect(onlyGemini.gemini).toEqual({ configured: true, model: 'gemini-2.0-flash' });
    expect(onlyGemini.groq.note).toMatch(/Gemini failover configured/i);
    expect(JSON.stringify(onlyGemini)).not.toMatch(/seed|demo|sample/i);
  });
});
