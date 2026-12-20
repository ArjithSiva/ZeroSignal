import { describe, expect, it, vi } from 'vitest';
import { createPwaInstallStore, isIosSafari, isStandalone, purgeRuntimeCaches, registerServiceWorker } from '../src/lib/pwa.js';

describe('pwa helpers', () => {
  it('purges runtime caches and legacy v1 cache while preserving shell cache', async () => {
    const store = new Set(['zerosignal-shell-v2', 'zerosignal-runtime-v2', 'zerosignal-runtime-old', 'zerosignal-v1', 'other-app']);
    const cachesApi = {
      keys: vi.fn(async () => [...store]),
      delete: vi.fn(async (k) => store.delete(k)),
    };
    const swController = { postMessage: vi.fn() };

    const res = await purgeRuntimeCaches({ cachesApi, swController });
    expect(res.deleted).toEqual(['zerosignal-runtime-v2', 'zerosignal-runtime-old', 'zerosignal-v1']);
    expect(store.has('zerosignal-shell-v2')).toBe(true);
    expect(store.has('other-app')).toBe(true);
    expect(swController.postMessage).toHaveBeenCalledWith({ type: 'PURGE_RUNTIME' });
  });

  it('handles missing Cache Storage and SW controller gracefully', async () => {
    const res = await purgeRuntimeCaches({ cachesApi: undefined, swController: undefined });
    expect(res.deleted).toEqual([]);
  });

  it('detects standalone mode via display-mode or navigator.standalone', () => {
    expect(isStandalone({ matchMedia: () => ({ matches: true }) }, {})).toBe(true);
    expect(isStandalone({ matchMedia: () => ({ matches: false }) }, { standalone: true })).toBe(true);
    expect(isStandalone({ matchMedia: () => ({ matches: false }) }, {})).toBe(false);
  });

  it('detects iOS Safari without matching Chrome on iOS or desktop', () => {
    expect(isIosSafari({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' })).toBe(true);
    expect(isIosSafari({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130.0 Mobile/15E148 Safari/604.1' })).toBe(false);
    expect(isIosSafari({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36' })).toBe(false);
  });

  it('does not reload on first-visit controllerchange, but reloads when replacing an existing controller', () => {
    const origNav = globalThis.navigator;
    const origWin = globalThis.window;

    function createEnv(initialController) {
      const listeners = new Map();
      const sw = {
        controller: initialController,
        addEventListener: vi.fn((ev, fn) => listeners.set(`sw:${ev}`, fn)),
        removeEventListener: vi.fn((ev) => listeners.delete(`sw:${ev}`)),
        register: vi.fn(async () => ({ waiting: null, addEventListener: vi.fn() })),
      };
      const reload = vi.fn();
      const win = {
        location: { reload },
        addEventListener: vi.fn((ev, fn) => listeners.set(`win:${ev}`, fn)),
        removeEventListener: vi.fn((ev) => listeners.delete(`win:${ev}`)),
      };
      Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: sw }, configurable: true });
      Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
      return { listeners, reload };
    }

    try {
      // First visit: no controller initially -> clients.claim() fires controllerchange -> no reload
      const firstVisit = createEnv(null);
      const cleanup1 = registerServiceWorker();
      firstVisit.listeners.get('sw:controllerchange')();
      expect(firstVisit.reload).not.toHaveBeenCalled();
      cleanup1();

      // Returning visit: controller existed -> controllerchange triggers single reload
      const updateVisit = createEnv({});
      const cleanup2 = registerServiceWorker();
      updateVisit.listeners.get('sw:controllerchange')();
      updateVisit.listeners.get('sw:controllerchange')();
      expect(updateVisit.reload).toHaveBeenCalledTimes(1);
      cleanup2();
    } finally {
      Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
      Object.defineProperty(globalThis, 'window', { value: origWin, configurable: true });
    }
  });

  it('manages shared PWA install state across banner dismissal, prompts, and installation', async () => {
    const map = new Map();
    const storage = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
    };
    const store = createPwaInstallStore({ standalone: false, iosSafari: false, storage });

    // Without beforeinstallprompt on desktop, promptInstall opens the desktop hint
    expect(await store.promptInstall()).toBe('desktop-hint');
    expect(store.getSnapshot().showDesktopHint).toBe(true);
    store.closeModals();
    expect(store.getSnapshot().showDesktopHint).toBe(false);

    // Dismissing the floating banner persists dismissal
    store.dismissBanner();
    expect(store.getSnapshot().dismissed).toBe(true);
    expect(map.get('zerosignal.pwaInstallDismissed')).toBe('1');

    // Native beforeinstallprompt still works from the Hero button even after dismissing the banner
    const prompt = vi.fn();
    store.setInstallEvent({ prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) });
    expect(await store.promptInstall()).toBe('accepted');
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().installEvent).toBe(null);

    // markInstalled hides all install affordances
    store.markInstalled();
    expect(store.getSnapshot().installed).toBe(true);
    expect(await store.promptInstall()).toBe('installed');

    // iOS Safari opens the Add to Home Screen guide
    const iosStore = createPwaInstallStore({ standalone: false, iosSafari: true, storage });
    expect(await iosStore.promptInstall()).toBe('ios-guide');
    expect(iosStore.getSnapshot().showIosGuide).toBe(true);
  });
});
