import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Accessible, ZeroSignal-themed custom dropdown replacing native <select>.
 * Supports Light/Dark/System themes, data-a11y, data-text-scale, Indic scripts,
 * keyboard navigation, click-outside dismiss, and auto flip-up positioning.
 */
export default function Select({
  id,
  value,
  onChange,
  options = [],
  placeholder = 'Select…',
  disabled = false,
  ariaLabel,
  ariaLabelledBy,
  title,
  className = '',
  compact = false,
}) {
  const autoId = useId();
  const triggerId = id || `${autoId}-trigger`;
  const listboxId = `${autoId}-listbox`;

  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const listRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const normalized = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'object' && opt !== null
          ? opt
          : { value: opt, label: String(opt) },
      ),
    [options],
  );

  const selectedIndex = normalized.findIndex((o) => String(o.value) === String(value));
  const selected = selectedIndex >= 0 ? normalized[selectedIndex] : null;

  const findEnabled = (start, step) => {
    const len = normalized.length;
    if (!len) return -1;
    let idx = start;
    for (let i = 0; i < len; i += 1) {
      idx = (idx + step + len) % len;
      if (!normalized[idx].disabled) return idx;
    }
    return -1;
  };

  const openMenu = (preferredIndex) => {
    if (disabled || normalized.length === 0) return;
    if (triggerRef.current && typeof triggerRef.current.getBoundingClientRect === 'function') {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = (globalThis.window?.innerHeight ?? 800) - rect.bottom;
      setOpenUp(spaceBelow < 220 && rect.top > spaceBelow);
    } else {
      setOpenUp(false);
    }
    const fallback = selectedIndex >= 0 && !normalized[selectedIndex]?.disabled ? selectedIndex : findEnabled(-1, 1);
    setActiveIndex(preferredIndex ?? fallback);
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    setActiveIndex(-1);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const selectIndex = (idx) => {
    const opt = normalized[idx];
    if (!opt || opt.disabled) return;
    onChange?.(opt.value);
    closeMenu(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        closeMenu(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = listRef.current?.querySelector(`[data-option-index="${activeIndex}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeIndex]);

  const onKeyDown = (e) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu(e.key === 'ArrowUp' ? findEnabled(0, -1) : undefined);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((cur) => findEnabled(cur < 0 ? -1 : cur, 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((cur) => findEnabled(cur < 0 ? 0 : cur, -1));
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(findEnabled(-1, 1));
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(findEnabled(0, -1));
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (activeIndex >= 0) selectIndex(activeIndex);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        break;
      case 'Tab':
        closeMenu(false);
        break;
      default:
        break;
    }
  };

  const sizeCls = compact
    ? 'min-h-11 sm:min-h-9 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm'
    : 'min-h-11 rounded-lg px-3 py-2 text-sm';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={`flex w-full items-center justify-between gap-2 border border-line bg-surface text-left text-ink transition-colors hover:border-line-strong focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-50 ${sizeCls}`}
      >
        <span className={`min-w-0 truncate ${selected ? 'text-ink' : 'text-muted'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={15}
          aria-hidden
          className={`shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-180 text-primary' : ''}`}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-labelledby={ariaLabelledBy || (ariaLabel ? undefined : triggerId)}
          aria-label={ariaLabel}
          className={`glass absolute left-0 right-0 z-[65] max-h-60 min-w-[max(100%,10rem)] overflow-y-auto rounded-xl border-line-strong bg-surface p-1 shadow-xl ${
            openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {normalized.map((opt, idx) => {
            const isSelected = idx === selectedIndex;
            const isActive = idx === activeIndex;
            return (
              <li
                key={String(opt.value)}
                id={`${listboxId}-opt-${idx}`}
                data-option-index={idx}
                role="option"
                aria-selected={isSelected}
                aria-disabled={opt.disabled || undefined}
                onMouseEnter={() => {
                  if (!opt.disabled) setActiveIndex(idx);
                }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectIndex(idx);
                }}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors sm:min-h-9 sm:py-1.5 ${
                  opt.disabled
                    ? 'cursor-not-allowed opacity-40'
                    : isSelected
                      ? 'bg-primary/15 font-semibold text-primary'
                      : isActive
                        ? 'bg-primary/10 text-ink'
                        : 'text-ink hover:bg-primary/10'
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate">{opt.label}</span>
                  {opt.hint && <span className="block truncate text-xs font-normal text-muted">{opt.hint}</span>}
                </span>
                {isSelected && <Check size={14} className="shrink-0 text-primary" aria-hidden />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
