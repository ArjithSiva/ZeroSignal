import { useEffect, useState } from 'react';

/**
 * Centralized motion tokens & Framer Motion primitives for ZeroSignal.
 * Subtle & snappy (150–300ms eases). Always pair with <MotionConfig reducedMotion="user">.
 */
export function isMotionDisabled() {
  if (typeof document !== 'undefined' && document.documentElement?.dataset?.survival === 'on') {
    return true;
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  return false;
}

/** Reactive hook returning true when `prefers-reduced-motion: reduce` OR `html[data-survival="on"]` is active. */
export function useMotionDisabled() {
  const [disabled, setDisabled] = useState(isMotionDisabled);

  useEffect(() => {
    const sync = () => setDisabled(isMotionDisabled());
    sync();

    let mql;
    const cleanups = [];
    if (typeof window !== 'undefined' && window.matchMedia) {
      try {
        mql = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', sync);
          cleanups.push(() => mql.removeEventListener('change', sync));
        } else if (typeof mql.addListener === 'function') {
          mql.addListener(sync);
          cleanups.push(() => mql.removeListener(sync));
        }
      } catch {
        /* ignore */
      }
    }

    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      const obs = new MutationObserver(sync);
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-survival'] });
      cleanups.push(() => obs.disconnect());
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }, []);

  return disabled;
}

export const EASE_SNAPPY = [0.22, 1, 0.36, 1];

export const SPRING_PILL = {
  type: 'spring',
  stiffness: 460,
  damping: 36,
  mass: 0.7,
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: 'some',
};

export const pageVariants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.22, ease: EASE_SNAPPY },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: 0.14, ease: EASE_SNAPPY },
  },
};

export const listContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.02,
    },
  },
};

export const listItem = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: EASE_SNAPPY },
  },
};
