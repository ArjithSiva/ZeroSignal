import { useSyncExternalStore } from 'react';

/**
 * PWA helpers: standalone detection, iOS Safari detection, runtime cache purge on logout,
 * prompt-based service worker registration, and shared install-prompt state.
 */
export const INSTALL_DISMISS_KEY = 'zerosignal.pwaInstallDismissed';

export function isStandalone(win = globalThis.window, nav = globalThis.navigator) {
  if (!win) return false;
  try {
    if (win.matchMedia?.('(display-mode: standalone)').matches) return true;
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

function readDismissed(storage) {
  try {
    return storage?.getItem(INSTALL_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Create a lightweight reactive store for PWA install state shared between
 * PwaManager (floating pill + install modals) and Landing (Hero Install button).
 */
export function createPwaInstallStore({
  standalone = isStandalone(),
  iosSafari = isIosSafari(),
  storage = typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : undefined,
} = {}) {
  let state = {
    installEvent: null,
    installed: Boolean(standalone),
    iosSafari: Boolean(iosSafari),
    dismissed: readDismissed(storage),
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
  const markInstalled = () =>
    patch({ installEvent: null, installed: true, showIosGuide: false, showDesktopHint: false });
  const dismissBanner = () => {
    try {
      storage?.setItem(INSTALL_DISMISS_KEY, '1');
    } catch {
      /* ignore storage errors */
    }
    patch({ dismissed: true, showIosGuide: false });
  };
  const closeModals = () => patch({ showIosGuide: false, showDesktopHint: false });

  const promptInstall = async () => {
    if (state.installed) return 'installed';
    if (state.installEvent) {
      const ev = state.installEvent;
      ev.prompt();
      try {
        const res = await ev.userChoice;
        if (res?.outcome === 'accepted') {
          patch({ installEvent: null });
          return 'accepted';
        }
        return 'dismissed';
      } catch {
        return 'error';
      }
    }
    if (state.iosSafari) {
      patch({ showIosGuide: true, showDesktopHint: false });
      return 'ios-guide';
    }
    patch({ showDesktopHint: true, showIosGuide: false });
    return 'desktop-hint';
  };

  return {
    getSnapshot,
    subscribe,
    setInstallEvent,
    markInstalled,
    dismissBanner,
    closeModals,
    promptInstall,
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
  return {
    ...snap,
    canOfferFloatingBanner: !snap.installed && !snap.dismissed && (Boolean(snap.installEvent) || snap.iosSafari),
    canShowInstallButton: !snap.installed,
    promptInstall: pwaInstallStore.promptInstall,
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
