import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { isStandalone } from '../src/lib/pwa.js';
import { createWakeLockController } from '../src/lib/wakeLock.js';

describe('Phase 12B: Wake Lock controller', () => {
  it('acquires, releases, and re-acquires on visibilitychange', async () => {
    const listeners = new Map();
    const release = vi.fn().mockResolvedValue(undefined);
    const sentinel = {
      release,
      addEventListener: (ev, fn) => listeners.set(ev, fn),
    };
    const request = vi.fn().mockResolvedValue(sentinel);
    const doc = { visibilityState: 'visible' };
    const ctrl = createWakeLockController({ nav: { wakeLock: { request } }, doc });

    expect(ctrl.isSupported).toBe(true);
    expect(await ctrl.acquire()).toBe(true);
    expect(ctrl.isActive()).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);

    // Simulate OS releasing wake lock when tab hides.
    listeners.get('release')?.();
    expect(ctrl.isActive()).toBe(false);

    // Returning to visible re-acquires.
    ctrl.onVisibilityChange();
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);

    await ctrl.release();
    expect(release).toHaveBeenCalledTimes(1);
    expect(ctrl.isActive()).toBe(false);
  });

  it('catches NotAllowedError cleanly without throwing', async () => {
    const err = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    const request = vi.fn().mockRejectedValue(err);
    const ctrl = createWakeLockController({ nav: { wakeLock: { request } }, doc: { visibilityState: 'visible' } });

    expect(await ctrl.acquire()).toBe(false);
    expect(ctrl.isActive()).toBe(false);
  });

  it('is a safe no-op when navigator.wakeLock is unsupported', async () => {
    const ctrl = createWakeLockController({ nav: {}, doc: { visibilityState: 'visible' } });
    expect(ctrl.isSupported).toBe(false);
    expect(await ctrl.acquire()).toBe(false);
    await expect(ctrl.release()).resolves.toBeUndefined();
  });
});

describe('Phase 12B: isStandalone detection', () => {
  it('detects standalone, fullscreen, and iOS navigator.standalone', () => {
    expect(
      isStandalone({ matchMedia: (q) => ({ matches: q === '(display-mode: standalone)' }) }, {}),
    ).toBe(true);
    expect(
      isStandalone({ matchMedia: (q) => ({ matches: q === '(display-mode: fullscreen)' }) }, {}),
    ).toBe(true);
    expect(
      isStandalone({ matchMedia: () => ({ matches: false }) }, { standalone: true }),
    ).toBe(true);
    expect(
      isStandalone({ matchMedia: () => ({ matches: false }) }, { standalone: false }),
    ).toBe(false);
  });
});

describe('Phase 12B: service worker v3 guards', () => {
  const swPath = path.resolve(import.meta.dirname, '../public/sw.js');
  const src = fs.readFileSync(swPath, 'utf8');

  it('bumps cache version to v3 and defines bounded MEDIA_LRU_MAX', () => {
    expect(src).toContain("const SHELL_CACHE = 'zerosignal-shell-v3'");
    expect(src).toContain("const RUNTIME_CACHE = 'zerosignal-runtime-v3'");
    expect(src).toContain("const MEDIA_CACHE = 'zerosignal-media-v3'");
    expect(src).toContain('const MEDIA_LRU_MAX = 20');
  });

  it('skips Range requests, non-200 responses, no-store/private, /api/*, and non-GET', () => {
    expect(src).toContain("req.headers?.get?.('range')");
    expect(src).toContain('res.status !== 200');
    expect(src).toContain("cc.includes('no-store')");
    expect(src).toContain("cc.includes('private')");
    expect(src).toContain("url.pathname.startsWith('/api/')");
    expect(src).toContain("if (req.method !== 'GET') return;");
  });
});
