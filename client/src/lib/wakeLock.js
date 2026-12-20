import { useCallback, useEffect, useRef, useState } from 'react';

export function isWakeLockSupported(nav = globalThis.navigator) {
  return Boolean(nav?.wakeLock && typeof nav.wakeLock.request === 'function');
}

/**
 * Create a standalone wake-lock controller (testable without React).
 */
export function createWakeLockController({
  nav = globalThis.navigator,
  doc = globalThis.document,
} = {}) {
  let sentinel = null;
  let active = false;

  const acquire = async () => {
    if (!isWakeLockSupported(nav)) return false;
    if (sentinel) return true;
    try {
      sentinel = await nav.wakeLock.request('screen');
      sentinel.addEventListener?.('release', () => {
        sentinel = null;
      });
      active = true;
      return true;
    } catch {
      sentinel = null;
      active = false;
      return false;
    }
  };

  const release = async () => {
    active = false;
    const s = sentinel;
    sentinel = null;
    if (s) {
      try {
        await s.release?.();
      } catch {
        /* ignore release failures */
      }
    }
  };

  const onVisibilityChange = () => {
    if (active && doc?.visibilityState === 'visible') {
      acquire().catch(() => {});
    }
  };

  return {
    isSupported: isWakeLockSupported(nav),
    isActive: () => Boolean(sentinel),
    acquire,
    release,
    onVisibilityChange,
  };
}

/**
 * Optional Screen Wake Lock hook for active CRITICAL alerts on mobile receivers.
 * Automatically releases on toggle off, unmount, or when `allowed` becomes false.
 */
export function useWakeLock(allowed) {
  const isSupported = isWakeLockSupported();
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const ctrlRef = useRef(null);

  if (!ctrlRef.current) {
    ctrlRef.current = createWakeLockController();
  }

  useEffect(() => {
    const ctrl = ctrlRef.current;
    if (!isSupported || !allowed || !enabled) {
      ctrl.release().then(() => setLocked(false));
      return undefined;
    }
    ctrl.acquire().then((ok) => setLocked(ok));
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        ctrl.acquire().then((ok) => setLocked(ok));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      ctrl.release().then(() => setLocked(false));
    };
  }, [isSupported, allowed, enabled]);

  const toggle = useCallback(() => {
    if (!isSupported || !allowed) return;
    setEnabled((v) => !v);
  }, [isSupported, allowed]);

  return { isSupported, enabled, locked, toggle };
}
