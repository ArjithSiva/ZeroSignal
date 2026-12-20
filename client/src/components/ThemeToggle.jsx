import { useId } from 'react';
import { motion } from 'framer-motion';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme.js';
import { SPRING_PILL } from '../lib/motion.js';

const OPTIONS = [
  ['light', 'Light', Sun],
  ['dark', 'Dark', Moon],
  ['system', 'System', Monitor],
];

/** Three-way theme switch. `labels` shows the words (Settings); otherwise icons only (navbar). */
export default function ThemeToggle({ labels = false }) {
  const { mode, setMode } = useTheme();
  const groupId = useId();
  return (
    <div role="radiogroup" aria-label="Colour theme" className="inline-flex items-center rounded-lg border border-line bg-surface p-0.5">
      {OPTIONS.map(([id, label, Icon]) => {
        const on = mode === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            onClick={() => setMode(id)}
            className={`relative inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:min-h-8 sm:min-w-0 sm:px-2 ${on ? 'text-on-primary' : 'text-muted hover:text-ink'}`}
          >
            {on && (
              <motion.span
                layoutId={`theme-pill-${groupId}`}
                transition={SPRING_PILL}
                className="absolute inset-0 rounded-md bg-primary"
                aria-hidden
              />
            )}
            <Icon size={14} aria-hidden className="relative z-10" />
            {labels && <span className="relative z-10">{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
