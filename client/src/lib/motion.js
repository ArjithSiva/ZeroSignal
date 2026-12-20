/**
 * Centralized motion tokens & Framer Motion primitives for ZeroSignal.
 * Subtle & snappy (150–300ms eases). Always pair with <MotionConfig reducedMotion="user">.
 */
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
