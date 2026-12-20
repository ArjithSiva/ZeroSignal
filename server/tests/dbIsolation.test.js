import { describe, expect, it } from 'vitest';
import { assertSafeSeedDb, loadConfig, redactMongoTarget } from '../src/config/env.js';
import { ALL_MODELS } from '../src/models/index.js';

describe('database isolation & seed safety guards', () => {
  it('defaults MONGODB_DB_NAME to zerosignal and honours explicit overrides', () => {
    const def = loadConfig({ NODE_ENV: 'development' });
    expect(def.mongoDbName).toBe('zerosignal');

    const custom = loadConfig({ NODE_ENV: 'development', MONGODB_DB_NAME: '  zerosignal_staging  ' });
    expect(custom.mongoDbName).toBe('zerosignal_staging');
  });

  it('redacts credentials and query strings when formatting <host>/<dbName>', () => {
    const out = redactMongoTarget('mongodb+srv://alice:s3cr3t@cluster0.abcde.mongodb.net/ignored?retryWrites=true&w=majority', 'zerosignal');
    expect(out).toBe('cluster0.abcde.mongodb.net/zerosignal');
    expect(out).not.toContain('alice');
    expect(out).not.toContain('s3cr3t');
    expect(out).not.toContain('retryWrites');
  });

  it('refuses to seed or clean the shared `test` database or non-zerosignal databases', () => {
    expect(() => assertSafeSeedDb('test')).toThrow(/Refusing to seed/);
    expect(() => assertSafeSeedDb('')).toThrow(/Refusing to seed/);
    expect(() => assertSafeSeedDb('other_project')).toThrow(/Refusing to seed/);
    expect(assertSafeSeedDb('zerosignal')).toBe('zerosignal');
    expect(assertSafeSeedDb('zerosignal_test_123')).toBe('zerosignal_test_123');
    expect(assertSafeSeedDb('custom_sandbox', { allowOverride: true })).toBe('custom_sandbox');
  });

  it('accepts gemini as a valid source in EmergencyMessage and AiUsage schemas', () => {
    const usage = new ALL_MODELS.AiUsage({
      kind: 'analyze',
      ok: true,
      source: 'gemini',
      latencyMs: 120,
      at: new Date(),
    });
    expect(usage.validateSync()).toBeUndefined();

    const msg = new ALL_MODELS.EmergencyMessage({
      original: 'Cyclone warning issued.',
      summary: 'Cyclone warning.',
      category: 'CYCLONE',
      priority: 'CRITICAL',
      aiMeta: { source: 'gemini', model: 'gemini-2.0-flash', latencyMs: 140, fallback: false },
      translations: { ta: { text: 'புயல் எச்சரிக்கை', summary: 'புயல்', action: 'பாதுகாப்பு', source: 'gemini' } },
      sentAt: new Date(),
    });
    expect(msg.validateSync()).toBeUndefined();
  });
});
