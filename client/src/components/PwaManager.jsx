import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, MonitorDown, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  isStandalone,
  pwaInstallStore,
  registerServiceWorker,
  subscribeDisplayModeChange,
  usePwaInstall,
} from '../lib/pwa.js';
import { useMotionDisabled } from '../lib/motion.js';
import { tint } from '../lib/theme.js';

const GUIDE_CONTENT = {
  'ios-safari': {
    title: 'Install ZeroSignal on iOS',
    icon: Share,
    steps: [
      'Tap the Share button in Safari’s toolbar.',
      'Scroll down and choose Add to Home Screen.',
      'Tap Add to keep verified alerts available offline.',
    ],
  },
  'android-chromium': {
    title: 'Install ZeroSignal on Android',
    icon: Smartphone,
    steps: [
      'Tap the browser menu (⋮) in the top-right corner.',
      'Select Install app or Add to Home screen.',
      'Confirm Install to launch ZeroSignal full-screen with offline alerts.',
    ],
  },
  'mobile-other': {
    title: 'Install ZeroSignal on Mobile',
    icon: Smartphone,
    steps: [
      'Open your browser menu.',
      'Look for Install app or Add to Home Screen.',
      'Confirm to pin ZeroSignal for quick offline access.',
    ],
  },
  desktop: {
    title: 'Install ZeroSignal',
    icon: MonitorDown,
    steps: [
      'Open your browser menu (⋮) or click the install icon in the address bar.',
      'Select Install ZeroSignal or Add to Home Screen.',
      'Keep verified alerts available offline even when the network drops.',
    ],
  },
};

export default function PwaManager() {
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const {
    isInstalled,
    platform,
    guideOpen,
    canOfferFloatingBanner,
    triggerInstall,
    dismissBanner,
    closeGuide,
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
    if (isStandalone()) pwaInstallStore.markInstalled();
    const unsubMedia = subscribeDisplayModeChange(() => pwaInstallStore.markInstalled());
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
      unsubMedia();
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
    if (!guideOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeGuide();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guideOpen, closeGuide]);

  const guide = GUIDE_CONTENT[platform] ?? GUIDE_CONTENT.desktop;
  const GuideIcon = guide.icon;
  const reduced = useMotionDisabled();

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

      {!isInstalled && canOfferFloatingBanner && (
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
            onClick={triggerInstall}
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

      <AnimatePresence>
        {!isInstalled && guideOpen && (
          <motion.div
            key="pwa-install-guide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            className="no-print fixed inset-0 z-50 flex items-end justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:items-center"
            style={{ background: 'var(--scrim)' }}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={reduced ? { duration: 0 } : { duration: 0.16 }}
            onClick={closeGuide}
          >
            <motion.div
              className="glass max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl p-5"
              drag={reduced ? false : 'y'}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 80 || info.velocity.y > 450) closeGuide();
              }}
              initial={reduced ? false : { y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduced ? undefined : { y: 20, opacity: 0 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong sm:hidden" aria-hidden />
              <div className="flex items-start justify-between gap-2">
                <h2 id="pwa-install-guide-title" className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                  <GuideIcon size={18} className="shrink-0 text-primary" aria-hidden /> {guide.title}
                </h2>
                <button
                  type="button"
                  onClick={closeGuide}
                  aria-label="Close install instructions"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink"
                >
                  <X size={16} aria-hidden />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-muted">
                {guide.steps.map((step, i) => (
                  <li key={step}>
                    <span className="font-semibold text-ink">{i + 1}.</span> {step}
                  </li>
                ))}
              </ol>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
