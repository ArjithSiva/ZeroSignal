import { useSyncExternalStore } from 'react';

/**
 * PWA helpers: standalone/fullscreen detection, platform detection, runtime cache purge on logout,
 * prompt-based service worker registration, and shared install-prompt state.
 */
export const INSTALL_DISMISS_KEY = 'zerosignal.pwaInstallDismissed';

export function isStandalone(win = globalThis.window, nav = globalThis.navigator) {
  if (!win) return false;
  try {
    if (win.matchMedia?.('(display-mode: standalone)').matches) return true;
    if (win.matchMedia?.('(display-mode: fullscreen)').matches) return true;
  } catch {
    /* ignore */
  }
  return nav?.standalone === true;
}

export function isIosSafari(nav = globalThis.navigator) {
  if (!nav?.userAgent) return false;
  const ua = nav.userAgent;
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  const isSafari = /Safari/i.test(ua);
  return isIos && isSafari && !isOtherBrowser;
}

/**
 * Classify the current browser platform for tailored install guidance.
 * @returns {'ios-safari' | 'android-chromium' | 'mobile-other' | 'desktop'}
 */
export function detectPlatform(nav = globalThis.navigator) {
  if (isIosSafari(nav)) return 'ios-safari';
  const ua = nav?.userAgent ?? '';
  const isAndroid = /Android/i.test(ua);
  const isChromium = /Chrome|Chromium|EdgA|SamsungBrowser|Brave/i.test(ua) && !/Firefox/i.test(ua);
  if (isAndroid && isChromium) return 'android-chromium';
  if (/Mobi|Android|iPhone|iPad|iPod/i.test(ua)) return 'mobile-other';
  return 'desktop';
}

/**
 * Subscribe to `display-mode: standalone` / `fullscreen` changes.
 * Guarded for jsdom and older Safari (`addListener` fallback).
 */
export function subscribeDisplayModeChange(onInstalled, win = globalThis.window) {
  if (!win?.matchMedia) return () => {};
  const queries = ['(display-mode: standalone)', '(display-mode: fullscreen)'];
  const cleanups = [];
  for (const q of queries) {
    let mql;
    try {
      mql = win.matchMedia(q);
    } catch {
      continue;
    }
    if (!mql) continue;
    const handler = (e) => {
      if (e?.matches) onInstalled?.();
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', handler);
      cleanups.push(() => mql.removeEventListener('change', handler));
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(handler);
      cleanups.push(() => mql.removeListener(handler));
    }
  }
  return () => {
    for (const fn of cleanups) fn();
  };
}

function readDismissed(storage) {
  try {
    return storage?.getItem(INSTALL_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Create a lightweight reactive store for PWA install state shared across
 * PwaManager, Landing, LandingNav, and Layout.
 */
export function createPwaInstallStore({
  standalone = isStandalone(),
  iosSafari = isIosSafari(),
  platform = iosSafari ? 'ios-safari' : detectPlatform(),
  storage = typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : undefined,
} = {}) {
  let state = {
    installEvent: null,
    installed: Boolean(standalone),
    iosSafari: Boolean(iosSafari),
    platform,
    dismissed: readDismissed(storage),
    guideOpen: false,
    showIosGuide: false,
    showDesktopHint: false,
  };
  const listeners = new Set();

  const emit = () => {
    for (const l of listeners) l();
  };
  const patch = (next) => {
    state = { ...state, ...next };
    emit();
  };

  const getSnapshot = () => state;
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const setInstallEvent = (event) => patch({ installEvent: event });
  const setPlatform = (nextPlatform) =>
    patch({ platform: nextPlatform, iosSafari: nextPlatform === 'ios-safari' });
  const markInstalled = () =>
    patch({
      installEvent: null,
      installed: true,
      guideOpen: false,
      showIosGuide: false,
      showDesktopHint: false,
    });
  const resetForTests = ({
    installed = false,
    nextPlatform = 'desktop',
    dismissed = false,
    installEvent = null,
  } = {}) =>
    patch({
      installed: Boolean(installed),
      platform: nextPlatform,
      iosSafari: nextPlatform === 'ios-safari',
      dismissed: Boolean(dismissed),
      installEvent,
      guideOpen: false,
      showIosGuide: false,
      showDesktopHint: false,
    });
  const openGuide = () => {
    if (state.installed) return;
    patch({
      guideOpen: true,
      showIosGuide: state.platform === 'ios-safari',
      showDesktopHint: state.platform !== 'ios-safari',
    });
  };
  const closeGuide = () => patch({ guideOpen: false, showIosGuide: false, showDesktopHint: false });
  const dismissBanner = () => {
    try {
      storage?.setItem(INSTALL_DISMISS_KEY, '1');
    } catch {
      /* ignore storage errors */
    }
    patch({ dismissed: true, guideOpen: false, showIosGuide: false });
  };
  const closeModals = closeGuide;

  const triggerInstall = async () => {
    if (state.installed) return 'installed';
    if (state.installEvent) {
      const ev = state.installEvent;
      patch({ installEvent: null });
      try {
        await ev.prompt();
        const res = await ev.userChoice;
        if (res?.outcome === 'accepted') {
          markInstalled();
          return 'accepted';
        }
        return 'dismissed';
      } catch {
        return 'error';
      }
    }
    openGuide();
    return state.platform === 'ios-safari' ? 'ios-guide' : 'desktop-hint';
  };

  return {
    getSnapshot,
    subscribe,
    setInstallEvent,
    setPlatform,
    markInstalled,
    resetForTests,
    openGuide,
    closeGuide,
    dismissBanner,
    closeModals,
    triggerInstall,
    promptInstall: triggerInstall,
  };
}

export const pwaInstallStore = createPwaInstallStore();

/** React hook returning the shared PWA install state & actions. */
export function usePwaInstall() {
  const snap = useSyncExternalStore(
    pwaInstallStore.subscribe,
    pwaInstallStore.getSnapshot,
    pwaInstallStore.getSnapshot,
  );
  const isInstalled = snap.installed;
  const canNativePrompt = Boolean(snap.installEvent);
  return {
    ...snap,
    isInstalled,
    canNativePrompt,
    canOfferFloatingBanner: !isInstalled && !snap.dismissed && (canNativePrompt || snap.iosSafari),
    canShowInstallButton: !isInstalled,
    openGuide: pwaInstallStore.openGuide,
    closeGuide: pwaInstallStore.closeGuide,
    triggerInstall: pwaInstallStore.triggerInstall,
    promptInstall: pwaInstallStore.triggerInstall,
    dismissBanner: pwaInstallStore.dismissBanner,
    closeModals: pwaInstallStore.closeModals,
  };
}

/**
 * Purge runtime caches (leaving the static app shell intact) so cached data never leaks across accounts.
 * Safe to call in environments without Cache Storage or Service Worker APIs.
 *
 * @returns {Promise<{ deleted: string[] }>}
 */
export async function purgeRuntimeCaches({
  cachesApi = globalThis.caches,
  swController = globalThis.navigator?.serviceWorker?.controller,
} = {}) {
  const deleted = [];
  if (cachesApi?.keys && cachesApi?.delete) {
    try {
      const keys = await cachesApi.keys();
      const targets = keys.filter((k) => k.startsWith('zerosignal-runtime') || k === 'zerosignal-v1');
      await Promise.all(
        targets.map(async (k) => {
          const ok = await cachesApi.delete(k);
          if (ok) deleted.push(k);
        }),
      );
    } catch {
      /* ignore cache errors */
    }
  }
  try {
    swController?.postMessage?.({ type: 'PURGE_RUNTIME' });
  } catch {
    /* ignore */
  }
  return { deleted };
}

/**
 * Register the service worker with prompt-based updates (never forces skipWaiting automatically).
 * Calls `onUpdate(registration)` when a new worker is waiting to activate.
 */
export function registerServiceWorker({ onUpdate } = {}) {
  if (!('serviceWorker' in navigator)) return undefined;
  let refreshing = false;
  const hadController = Boolean(navigator.serviceWorker.controller);
  const onControllerChange = () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  const onLoad = () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          onUpdate?.(reg);
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              onUpdate?.(reg);
            }
          });
        });
      })
      .catch(() => {});
  };

  window.addEventListener('load', onLoad, { once: true });
  return () => {
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    window.removeEventListener('load', onLoad);
  };
}
