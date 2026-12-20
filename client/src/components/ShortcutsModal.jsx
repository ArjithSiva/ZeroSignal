import { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

const SHORTCUTS = [
  { keys: ['Ctrl / ⌘', 'K'], desc: 'Open command palette (navigation & theme switching)' },
  { keys: ['?'], desc: 'Open / close this keyboard shortcuts cheat-sheet' },
  { keys: ['Alt', 'J'], desc: 'Toggle Judge Mode HUD' },
  { keys: ['Alt', 'S'], desc: 'Start Demo (on Demo page)' },
  { keys: ['Alt', 'A'], desc: 'Toggle Auto-pilot walkthrough (on Demo page)' },
  { keys: ['Alt', 'E'], desc: 'Trigger emergency alert (on Demo page)' },
  { keys: ['Alt', 'T'], desc: 'Cycle alert language (EN / TA / HI / TE)' },
  { keys: ['Alt', 'R'], desc: 'Reset simulated scenario (on Demo page)' },
  { keys: ['Esc'], desc: 'Close open modal, palette, or overlay' },
];

export default function ShortcutsModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'var(--scrim)' }}
      onClick={onClose}
    >
      <div className="glass max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <h2 id="shortcuts-modal-title" className="flex items-center gap-2 font-display text-lg font-bold text-ink">
            <Keyboard size={18} className="shrink-0 text-primary" aria-hidden /> Keyboard shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        <ul className="mt-4 divide-y divide-line-soft text-sm">
          {SHORTCUTS.map((item) => (
            <li key={item.desc} className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-muted">{item.desc}</span>
              <span className="flex shrink-0 items-center gap-1">
                {item.keys.map((k) => (
                  <kbd key={k} className="bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
