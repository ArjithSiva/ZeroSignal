/**
 * Sound, speech and vibration for alerts. Everything here is progressive: browsers that block
 * audio until a gesture, lack speech voices for a language, or have no vibration motor simply
 * do nothing — the visual alert never depends on any of it.
 */
import { LANGUAGES } from '@zerosignal/shared';
import { getPrefs } from './prefs.js';

let ctx = null;
const audioCtx = () => {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
};

/** Call from a user gesture so later alerts are allowed to make noise. */
export const unlockAudio = () => audioCtx();

const PATTERNS = {
  CRITICAL: { notes: [880, 660, 880, 660, 880], step: 0.18, vibrate: [300, 120, 300, 120, 600] },
  HIGH: { notes: [660, 520], step: 0.22, vibrate: [200, 100, 200] },
  NORMAL: { notes: [520], step: 0.2, vibrate: [120] },
  LOW: { notes: [440], step: 0.2, vibrate: [] },
};

export function alertTone(priority = 'NORMAL') {
  const p = getPrefs();
  const pat = PATTERNS[priority] ?? PATTERNS.NORMAL;
  if (p.vibrate && pat.vibrate.length) {
    try {
      navigator.vibrate?.(pat.vibrate);
    } catch {
      /* unsupported */
    }
  }
  if (!p.sound) return;
  const c = audioCtx();
  if (!c) return;
  pat.notes.forEach((f, i) => {
    const t = c.currentTime + i * pat.step;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'square';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + pat.step * 0.9);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + pat.step);
  });
}

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Does this browser have a voice for the language? (Tamil/Telugu voices are often missing.) */
export function hasVoice(lang) {
  if (!speechSupported()) return false;
  const code = (LANGUAGES[lang]?.speech ?? 'en-IN').toLowerCase();
  return window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(code.slice(0, 2)));
}

/** @returns {boolean} whether speech was started */
export function speak(text, lang = 'en') {
  if (!speechSupported() || !text) return false;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANGUAGES[lang]?.speech ?? 'en-IN';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

export const stopSpeaking = () => {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
};

/**
 * Play alert TTS via Bhashini backend (`/api/ai/tts`), falling back cleanly to
 * browser Web Speech API when offline or Bhashini is unconfigured.
 * @returns {Promise<{ provider: 'bhashini'|'webspeech'|'none', cached?: boolean }>}
 */
export async function playAlertTts({ text, lang = 'en', apiPost = null }) {
  if (!text) return { provider: 'none' };
  if (apiPost) {
    try {
      const { data } = await apiPost('/ai/tts', { text, lang });
      if (data?.audioUrl || data?.audioBase64) {
        const src = data.audioUrl || `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        const audio = new Audio(src);
        await audio.play();
        return { provider: data.provider || 'bhashini', cached: Boolean(data.cached) };
      }
    } catch {
      /* fall through to Web Speech API */
    }
  }
  return speak(text, lang) ? { provider: 'webspeech' } : { provider: 'none' };
}

/**
 * Encode an AudioBuffer (or raw Float32Array samples) into a 16 kHz mono 16-bit PCM WAV base64 string.
 * Client-side only — requires zero server-side FFmpeg.
 */
export function encodeWav16k(samplesInput, inputSampleRate = 16000) {
  const targetRate = 16000;
  const samples = samplesInput instanceof Float32Array ? samplesInput : samplesInput.getChannelData(0);
  const srcRate = samplesInput instanceof Float32Array ? inputSampleRate : samplesInput.sampleRate;
  const ratio = srcRate / targetRate;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));
  const buffer = new ArrayBuffer(44 + outLength * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + outLength * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true);  // PCM format
  view.setUint16(22, 1, true);  // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, outLength * 2, true);

  let offset = 44;
  for (let i = 0; i < outLength; i++) {
    const s = Math.max(-1, Math.min(1, samples[Math.floor(i * ratio)] ?? 0));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
