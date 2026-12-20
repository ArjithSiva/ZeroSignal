import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Menu, X } from 'lucide-react';
import Logo from '../Logo.jsx';
import ThemeToggle from '../ThemeToggle.jsx';
import { homeFor, useAuth } from '../../context/authContextValue.js';
import { usePwaInstall } from '../../lib/pwa.js';

const LINKS = [
  ['/sandbox', 'Try Demo'],
  ['#simulator', 'Simulator'],
  ['#how', 'How it works'],
  ['#features', 'Features'],
  ['#honesty', 'Real vs. Sim'],
  ['#architecture', 'Architecture'],
  ['#scenarios', 'Scenarios'],
];

export default function LandingNav() {
  const { user } = useAuth();
  const { isInstalled, triggerInstall } = usePwaInstall();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
        <Link
          to="/"
          aria-label="ZeroSignal home"
          onClick={() => {
            setOpen(false);
            if (window.location.pathname === '/') {
              const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
              window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
            }
          }}
          className="inline-flex min-h-11 shrink-0 items-center"
        >
          <Logo />
        </Link>

        <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="Landing sections">
          {LINKS.map(([href, label]) =>
            href.startsWith('/') ? (
              <Link
                key={href}
                to={href}
                className="rounded-lg px-2.5 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
              >
                {label}
              </Link>
            ) : (
              <a
                key={href}
                href={href}
                className="rounded-lg px-2.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-raised hover:text-ink"
              >
                {label}
              </a>
            ),
          )}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {!isInstalled && (
            <button
              type="button"
              onClick={triggerInstall}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-primary/40 bg-primary/10 px-2.5 text-xs font-semibold text-primary transition hover:bg-primary/15 lg:hidden"
            >
              <Download size={14} aria-hidden />
              <span>Install</span>
            </button>
          )}
          <div className="hidden sm:flex">
            <ThemeToggle />
          </div>
          {user ? (
            <Link
              to={homeFor(user.role)}
              className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-display font-bold text-on-primary transition hover:brightness-110"
            >
              Open app
            </Link>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/login"
                className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-xl border border-line px-3.5 text-sm font-semibold leading-none text-ink transition-colors hover:border-primary hover:text-primary"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-xl border border-transparent bg-primary px-3.5 font-display text-sm font-semibold leading-none text-on-primary transition hover:brightness-110"
              >
                Register
              </Link>
            </div>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:text-ink lg:hidden"
          >
            {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-line bg-surface/95 px-4 py-3 lg:hidden" aria-label="Landing sections (mobile)">
          <div className="flex flex-col gap-1">
            {LINKS.map(([href, label]) =>
              href.startsWith('/') ? (
                <Link
                  key={href}
                  to={href}
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10"
                >
                  {label}
                </Link>
              ) : (
                <a
                  key={href}
                  href={href}
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-raised hover:text-ink"
                >
                  {label}
                </a>
              ),
            )}
            {!user && (
              <div className="mt-2 flex gap-2 border-t border-line pt-3 sm:hidden">
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-line px-3.5 text-sm font-semibold leading-none text-ink"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-transparent bg-primary px-3.5 font-display text-sm font-semibold leading-none text-on-primary transition hover:brightness-110"
                >
                  Register
                </Link>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between border-t border-line pt-3 sm:hidden">
              <span className="text-xs font-medium text-muted">Theme</span>
              <ThemeToggle />
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
