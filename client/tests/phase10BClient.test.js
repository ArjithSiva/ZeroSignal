import { describe, expect, it, vi } from 'vitest';
import { LANGUAGE_CODES, OFFLINE_LANGUAGE_CODES } from '@zerosignal/shared';
import { encodeWav16k, playAlertTts } from '../src/lib/audio.js';

describe('Phase 10B — audio helpers & 7-language pickers', () => {
  it('encodes Float32Array samples into a valid 16 kHz mono PCM WAV header', () => {
    const samples = new Float32Array(1600);
    samples.fill(0.25);
    const b64 = encodeWav16k(samples, 16000);
    const bin = atob(b64);
    expect(bin.slice(0, 4)).toBe('RIFF');
    expect(bin.slice(8, 12)).toBe('WAVE');
    expect(bin.slice(12, 16)).toBe('fmt ');
    expect(bin.slice(36, 40)).toBe('data');
    expect(bin.length).toBe(44 + 1600 * 2);
  });

  it('uses Bhashini TTS when available and falls back gracefully when unavailable', async () => {
    const playSpy = vi.fn(async () => {});
    const origAudio = globalThis.Audio;
    globalThis.Audio = class {
      constructor(src) { this.src = src; }
      play() { return playSpy(); }
    };
    try {
      const apiPostOk = vi.fn(async () => ({ data: { audioBase64: 'UklGRg==', mimeType: 'audio/wav', provider: 'bhashini', cached: true } }));
      const r1 = await playAlertTts({ text: 'Evacuate now', lang: 'ta', apiPost: apiPostOk });
      expect(r1).toEqual({ provider: 'bhashini', cached: true });
      expect(playSpy).toHaveBeenCalledTimes(1);

      const apiPostDown = vi.fn(async () => ({ data: { unavailable: true, fallback: 'webspeech' } }));
      const r2 = await playAlertTts({ text: 'Evacuate now', lang: 'ta', apiPost: apiPostDown });
      expect(['webspeech', 'none']).toContain(r2.provider);
    } finally {
      globalThis.Audio = origAudio;
    }
  });

  it('exposes all 7 online languages and marks 4 bundled offline languages', () => {
    expect(LANGUAGE_CODES).toEqual(expect.arrayContaining(['en', 'ta', 'hi', 'te', 'ml', 'kn', 'bn']));
    expect(OFFLINE_LANGUAGE_CODES).toEqual(['en', 'ta', 'hi', 'te']);
  });
});
