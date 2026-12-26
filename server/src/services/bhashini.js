/**
 * Bhashini Indic AI client (ULCA pipeline discovery + Dhruva inference).
 * Supports NMT translation, TTS audio synthesis, and ASR voice dictation for EN/TA/HI/TE/ML/KN/BN.
 * Backend-only: BHASHINI_USER_ID and BHASHINI_API_KEY are never exposed to the browser.
 * Gracefully returns null / disabled when unconfigured so Groq -> Gemini -> Rules fallback runs cleanly.
 */
import crypto from 'node:crypto';
import { recordProviderError } from './healthErrors.js';

export const BHASHINI_LANGS = Object.freeze(['en', 'ta', 'hi', 'te', 'ml', 'kn', 'bn']);
const PIPELINE_CACHE_TTL_SEC = 6 * 3600;
const RESULT_CACHE_TTL_SEC = 24 * 3600;

export class BhashiniError extends Error {
  constructor(kind, message, status = null) {
    super(message);
    this.name = 'BhashiniError';
    this.kind = kind;
    this.status = status;
  }
}

function cacheKey(task, lang, text) {
  const hash = crypto.createHash('sha256').update(`${task}|${lang}|${String(text ?? '').trim().toLowerCase()}`).digest('hex').slice(0, 32);
  return `zs:bhashini:${task}:${lang}:${hash}`;
}

async function fetchWithRetry(url, init, { fetchImpl, timeoutMs, retries = 1 }) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { ...init, signal: ctrl.signal });
      if (res.status >= 500 && attempt < retries) {
        lastErr = new BhashiniError('SERVER_ERROR', `Bhashini HTTP ${res.status}`, res.status);
        continue;
      }
      return res;
    } catch (err) {
      const isTimeout = err?.name === 'AbortError';
      lastErr = new BhashiniError(isTimeout ? 'TIMEOUT' : 'NETWORK', err.message || 'Bhashini request failed');
      if (attempt >= retries) throw lastErr;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

/**
 * @param {object} cfg `config.bhashini`
 * @param {{ cache?: object, fetchImpl?: Function }} [opts]
 */
export function createBhashiniClient(cfg = {}, { cache = null, fetchImpl = fetch } = {}) {
  const enabled = Boolean(cfg.userId && cfg.apiKey);
  const pipelineId = cfg.pipelineId || '64392f96daac500b55c543cd';
  const ulcaUrl = cfg.ulcaUrl || 'https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline';
  const defaultInferenceUrl = cfg.inferenceUrl || 'https://dhruva-api.bhashini.gov.in/services/inference/pipeline';
  const timeoutMs = cfg.timeoutMs || 10_000;

  async function discoverPipeline(taskType, language) {
    if (!enabled) throw new BhashiniError('NO_KEY', 'Bhashini credentials not configured');
    const key = `zs:bhashini:pipe:${pipelineId}:${taskType}:${language.sourceLanguage}:${language.targetLanguage || ''}`;
    const cached = await cache?.getJson(key).catch(() => null);
    if (cached?.serviceId && cached?.callbackUrl && cached?.authValue) return cached;

    const taskEntry = { taskType, config: { language } };
    const res = await fetchWithRetry(
      ulcaUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          userID: cfg.userId,
          ulcaApiKey: cfg.apiKey,
        },
        body: JSON.stringify({
          pipelineTasks: [taskEntry],
          pipelineRequestConfig: { pipelineId },
        }),
      },
      { fetchImpl, timeoutMs },
    );

    if (!res.ok) {
      const err = new BhashiniError('DISCOVERY_FAILED', `ULCA discovery failed (${res.status})`, res.status);
      await recordProviderError(cache, 'bhashini', err);
      throw err;
    }
    const data = await res.json();
    const callbackUrl = data?.pipelineInferenceAPIEndPoint?.callbackUrl || defaultInferenceUrl;
    const authName = data?.pipelineInferenceAPIEndPoint?.inferenceApiKey?.name || 'Authorization';
    const authValue = data?.pipelineInferenceAPIEndPoint?.inferenceApiKey?.value;
    const serviceId = data?.pipelineResponseConfig?.[0]?.config?.[0]?.serviceId;
    if (!authValue || !serviceId) {
      throw new BhashiniError('DISCOVERY_INVALID', 'ULCA discovery response missing inference key or serviceId');
    }

    const resolved = { callbackUrl, authName, authValue, serviceId };
    await cache?.setJson(key, resolved, PIPELINE_CACHE_TTL_SEC).catch(() => {});
    return resolved;
  }

  async function runInference(pipe, pipelineTasks) {
    const res = await fetchWithRetry(
      pipe.callbackUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [pipe.authName]: pipe.authValue,
        },
        body: JSON.stringify({ pipelineTasks }),
      },
      { fetchImpl, timeoutMs },
    );
    if (!res.ok) {
      const err = new BhashiniError('INFERENCE_FAILED', `Dhruva inference failed (${res.status})`, res.status);
      await recordProviderError(cache, 'bhashini', err);
      throw err;
    }
    return res.json();
  }

  /**
   * Translate text between Indic languages (EN/TA/HI/TE/ML/KN/BN).
   */
  async function translateIndic({ text, sourceLang = 'en', targetLang }) {
    if (!enabled) throw new BhashiniError('NO_KEY', 'Bhashini credentials not configured');
    if (!BHASHINI_LANGS.includes(sourceLang) || !BHASHINI_LANGS.includes(targetLang)) {
      throw new BhashiniError('UNSUPPORTED_LANG', `Unsupported language pair ${sourceLang}->${targetLang}`);
    }
    const ck = cacheKey('nmt', `${sourceLang}-${targetLang}`, text);
    const hit = await cache?.getJson(ck).catch(() => null);
    if (hit?.text) return { ...hit, cached: true };

    const started = Date.now();
    const pipe = await discoverPipeline('translation', { sourceLanguage: sourceLang, targetLanguage: targetLang });
    const data = await runInference(pipe, [
      {
        taskType: 'translation',
        config: {
          language: { sourceLanguage: sourceLang, targetLanguage: targetLang },
          serviceId: pipe.serviceId,
        },
      },
      { inputData: { input: [{ source: text }] } },
    ]);
    const translated = data?.pipelineResponse?.[0]?.output?.[0]?.target;
    if (!translated || typeof translated !== 'string') {
      throw new BhashiniError('INVALID_OUTPUT', 'Bhashini NMT returned empty translation');
    }
    const result = {
      text: translated.trim(),
      source: 'bhashini',
      model: pipe.serviceId,
      latencyMs: Date.now() - started,
      cached: false,
    };
    await cache?.setJson(ck, result, RESULT_CACHE_TTL_SEC).catch(() => {});
    return result;
  }

  /**
   * Synthesize speech (TTS) returning a clean contract ready for Phase 11 Cloudinary CDN swap.
   */
  async function synthesizeSpeech({ text, lang = 'ta', gender = 'female' }) {
    if (!enabled) throw new BhashiniError('NO_KEY', 'Bhashini credentials not configured');
    if (!BHASHINI_LANGS.includes(lang)) throw new BhashiniError('UNSUPPORTED_LANG', `Unsupported TTS language: ${lang}`);
    const ck = cacheKey('tts', `${lang}-${gender}`, text);
    const hit = await cache?.getJson(ck).catch(() => null);
    if (hit?.audioBase64 || hit?.audioUrl) return { ...hit, cached: true };

    const started = Date.now();
    const pipe = await discoverPipeline('tts', { sourceLanguage: lang });
    const data = await runInference(pipe, [
      {
        taskType: 'tts',
        config: {
          language: { sourceLanguage: lang },
          serviceId: pipe.serviceId,
          gender,
          samplingRate: 22050,
        },
      },
      { inputData: { input: [{ source: text }] } },
    ]);
    const audioBase64 = data?.pipelineResponse?.[0]?.audio?.[0]?.audioContent;
    if (!audioBase64) throw new BhashiniError('INVALID_OUTPUT', 'Bhashini TTS returned empty audio');
    const result = {
      audioBase64,
      audioUrl: null,
      mimeType: 'audio/wav',
      provider: 'bhashini',
      model: pipe.serviceId,
      latencyMs: Date.now() - started,
      cached: false,
    };
    await cache?.setJson(ck, result, RESULT_CACHE_TTL_SEC).catch(() => {});
    return result;
  }

  /**
   * Transcribe broadcaster voice clip (ASR, 16 kHz mono PCM WAV base64).
   */
  async function transcribeSpeech({ audioBase64, lang = 'en', audioFormat = 'wav' }) {
    if (!enabled) throw new BhashiniError('NO_KEY', 'Bhashini credentials not configured');
    if (!BHASHINI_LANGS.includes(lang)) throw new BhashiniError('UNSUPPORTED_LANG', `Unsupported ASR language: ${lang}`);
    const started = Date.now();
    const pipe = await discoverPipeline('asr', { sourceLanguage: lang });
    const data = await runInference(pipe, [
      {
        taskType: 'asr',
        config: {
          language: { sourceLanguage: lang },
          serviceId: pipe.serviceId,
          audioFormat,
          samplingRate: 16000,
        },
      },
      { inputData: { audio: [{ audioContent: audioBase64 }] } },
    ]);
    const transcript = data?.pipelineResponse?.[0]?.output?.[0]?.source;
    if (!transcript || typeof transcript !== 'string') {
      throw new BhashiniError('INVALID_OUTPUT', 'Bhashini ASR returned empty transcript');
    }
    return {
      text: transcript.trim(),
      provider: 'bhashini',
      model: pipe.serviceId,
      latencyMs: Date.now() - started,
    };
  }

  return {
    enabled,
    pipelineId,
    supportedLanguages: BHASHINI_LANGS,
    translateIndic,
    synthesizeSpeech,
    transcribeSpeech,
  };
}
