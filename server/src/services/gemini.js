/**
 * Minimal Google Gemini REST client (generateContent JSON mode) using Node's built-in fetch.
 * Backend-only: the API key is read from server config and never leaves this process.
 *
 * Maps errors to GroqError kinds so createAiService() can fail over uniformly:
 * Groq → Gemini → labelled rule-based classifier.
 */
import { GroqError } from './groq.js';

/**
 * @param {{ apiKey: string, model: string, timeoutMs: number, baseUrl: string }} cfg
 * @param {typeof fetch} [fetchImpl] injectable for tests
 */
export function createGeminiClient(cfg, fetchImpl = globalThis.fetch) {
  const enabled = Boolean(cfg?.apiKey);
  const model = cfg?.model;
  const baseUrl = String(cfg?.baseUrl || '').replace(/\/$/, '');
  const timeoutMs = cfg?.timeoutMs || 8000;

  /**
   * Request a JSON-object completion matching the Groq client contract.
   * @param {Array<{ role: 'system'|'user', content: string }>} messages
   * @returns {Promise<{ content: string, latencyMs: number, model: string }>}
   */
  async function chatJson(messages) {
    if (!enabled) throw new GroqError('NO_KEY', 'GEMINI_API_KEY is not configured');

    const systemText = messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');
    const userText = messages
      .filter((m) => m.role !== 'system')
      .map((m) => m.content)
      .join('\n\n');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const started = Date.now();
    try {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
      const body = {
        contents: [{ role: 'user', parts: [{ text: userText }] }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1200,
          responseMimeType: 'application/json',
        },
      };
      if (systemText) {
        body.systemInstruction = { parts: [{ text: systemText }] };
      }

      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (res.status === 429) throw new GroqError('RATE_LIMIT', 'Gemini rate limit reached');
      if (res.status >= 500) throw new GroqError('UNAVAILABLE', `Gemini returned HTTP ${res.status}`);
      if (res.status === 401 || res.status === 403) throw new GroqError('UNAVAILABLE', 'Gemini rejected the API key');
      if (!res.ok) throw new GroqError('BAD_RESPONSE', `Gemini returned HTTP ${res.status}`);

      const data = await res.json();
      const content = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof content !== 'string' || !content.trim()) {
        throw new GroqError('BAD_RESPONSE', 'Gemini returned an empty completion');
      }
      return { content, latencyMs: Date.now() - started, model: data.modelVersion || model };
    } catch (err) {
      if (err instanceof GroqError) throw err;
      if (err?.name === 'AbortError') throw new GroqError('TIMEOUT', `Gemini did not answer within ${timeoutMs} ms`);
      throw new GroqError('UNAVAILABLE', 'Could not reach Gemini');
    } finally {
      clearTimeout(timer);
    }
  }

  return { enabled, model, chatJson };
}
