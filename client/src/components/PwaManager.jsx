import { useEffect, useState } from 'react';
import { Download, MonitorDown, Share, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import { pwaInstallStore, registerServiceWorker, usePwaInstall } from '../lib/pwa.js';
import { tint } from '../lib/theme.js';

export default function PwaManager() {
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const {
    canOfferFloatingBanner,
    showIosGuide,
    showDesktopHint,
    promptInstall,
    dismissBanner,
    closeModals,
  } = usePwaInstall();

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      pwaInstallStore.setInstallEvent(e);
    };
    const onInstalled = () => {
      pwaInstallStore.markInstalled();
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    return registerServiceWorker({
      onUpdate(reg) {
        toast('New version available', {
          description: 'Reload to apply the latest ZeroSignal update.',
          duration: Infinity,
          action: {
            label: 'Reload',
            onClick: () => reg.waiting?.postMessage({ type: 'SKIP_WAITING' }),
          },
        });
      },
    });
  }, []);

  useEffect(() => {
    if (!showIosGuide && !showDesktopHint) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeModals();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIosGuide, showDesktopHint, closeModals]);

  return (
    <>
      {!online && (
        <div
          role="status"
          aria-live="polite"
          className="no-print relative z-30 border-b border-warning/40 px-4 py-1.5 text-center text-xs font-medium text-warning"
          style={{ background: tint('var(--color-warning)', 14) }}
        >
          <WifiOff className="mr-1.5 inline size-3.5 align-text-bottom" aria-hidden />
          Offline — displaying last verified alert (cached)
        </div>
      )}

      {canOfferFloatingBanner && (
        <aside
          aria-label="Install ZeroSignal"
          className="no-print glass fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 flex items-center gap-3 rounded-2xl border-primary/35 p-3 shadow-lg sm:left-auto sm:max-w-sm md:bottom-4"
        >
          <span
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-primary"
            style={{ background: tint('var(--color-primary)', 14) }}
            aria-hidden
          >
            <Download size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-xs font-bold text-ink">Install ZeroSignal</p>
            <p className="text-[11px] leading-snug text-muted">Offline shell &amp; verified alerts</p>
          </div>
          <button
            type="button"
            onClick={promptInstall}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-3.5 text-xs font-display font-bold text-on-primary transition hover:brightness-110"
          >
            Install
          </button>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label="Dismiss install prompt"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink"
          >
            <X size={16} aria-hidden />
          </button>
        </aside>
      )}

      {showIosGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="no-print fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          style={{ background: 'var(--scrim)' }}
          onClick={closeModals}
        >
          <div
            className="glass max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 id="ios-install-title" className="font-display text-lg font-bold text-ink">
                Install ZeroSignal on iOS
              </h2>
              <button
                type="button"
                onClick={closeModals}
                aria-label="Close iOS install instructions"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <ol className="mt-3 space-y-2 text-sm text-muted">
              <li>
                1. Tap the <Share className="mx-0.5 inline size-4 align-text-bottom text-primary" aria-hidden /> <strong className="text-ink">Share</strong> button in Safari’s toolbar.
              </li>
              <li>
                2. Scroll down and tap <strong className="text-ink">Add to Home Screen</strong>.
              </li>
              <li>
                3. Tap <strong className="text-ink">Add</strong> to keep ZeroSignal available offline.
              </li>
            </ol>
          </div>
        </div>
      )}

      {showDesktopHint && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="desktop-install-title"
          className="no-print fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          style={{ background: 'var(--scrim)' }}
          onClick={closeModals}
        >
          <div
            className="glass max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 id="desktop-install-title" className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                <MonitorDown size={18} className="shrink-0 text-primary" aria-hidden /> Install ZeroSignal
              </h2>
              <button
                type="button"
                onClick={closeModals}
                aria-label="Close install instructions"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Open your browser menu (<strong className="text-ink">⋮</strong> or address bar icon) and select <strong className="text-ink">Install ZeroSignal</strong> or <strong className="text-ink">Add to Home Screen</strong> to keep verified alerts available offline.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
