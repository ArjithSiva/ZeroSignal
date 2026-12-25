import { RotateCw } from 'lucide-react';
import { themedReload } from '../lib/appShell.js';
import { shouldUseSseTransport } from '../lib/realtimeAdapter.js';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Accessibility, BarChart3, Download, Keyboard, LayoutDashboard, LogOut, PlayCircle, Settings, Shield, Smartphone } from 'lucide-react';
import { SPRING_PILL, pageVariants } from '../lib/motion.js';
import { useAuth } from '../context/authContextValue.js';
import { setPref, usePrefs } from '../lib/prefs.js';
import { usePwaInstall } from '../lib/pwa.js';
import { closeSocket, socketEvents } from '../lib/socket.js';
import { tint } from '../lib/theme.js';
import ThemeToggle from './ThemeToggle.jsx';
import CommandPalette from './CommandPalette.jsx';
import { demoAction } from '../lib/demoAction.js';
import ShortcutsModal from './ShortcutsModal.jsx';
import JudgeHUD from './JudgeHUD.jsx';
import Logo from './Logo.jsx';

const NAV = {
  broadcaster: [
    ['/dashboard', 'Broadcast', LayoutDashboard],
    ['/analytics', 'Analytics', BarChart3],
    ['/demo', 'Demo', PlayCircle],
    ['/receiver', 'Receiver', Smartphone],
    ['/settings', 'Settings', Settings],
  ],
  receiver: [
    ['/receiver', 'Receiver', Smartphone],
    ['/settings', 'Settings', Settings],
  ],
  admin: [
    ['/admin', 'Admin', Shield],
    ['/dashboard', 'Broadcast', LayoutDashboard],
    ['/analytics', 'Analytics', BarChart3],
    ['/demo', 'Demo', PlayCircle],
    ['/receiver', 'Receiver', Smartphone],
    ['/settings', 'Settings', Settings],
  ],
};

function RelayStatusBanner() {
  const [state, setState] = useState({ visible: false, attempt: 0 });
  useEffect(() => {
    let slowTimer = null;
    const onStatus = (e) => {
      const d = e.detail ?? {};
      clearTimeout(slowTimer);
      if (d.state === 'connected' || d.state === 'idle') {
        setState({ visible: false, attempt: 0 });
      } else if (d.state === 'connecting' || d.state === 'reconnecting') {
        const delay = d.attempt >= 2 ? 0 : 2500;
        slowTimer = setTimeout(() => setState({ visible: true, attempt: d.attempt ?? 0 }), delay);
      }
    };
    socketEvents.addEventListener('status', onStatus);
    return () => {
      clearTimeout(slowTimer);
      socketEvents.removeEventListener('status', onStatus);
    };
  }, []);
  if (!state.visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print border-b border-warning/35 px-4 py-1.5 text-center text-xs font-medium text-warning"
      style={{ background: tint('var(--color-warning)', 10) }}
    >
      Waking real-time relay…{state.attempt > 1 ? ` (attempt ${state.attempt})` : ' This can take up to a minute on free hosting.'}
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { isInstalled, triggerInstall } = usePwaInstall();
  const prefs = usePrefs();
  const nav = useNavigate();
  const location = useLocation();
  const [palette, setPalette] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const links = NAV[user?.role] ?? [];

  useEffect(() => {
    const keys = { s: 'start', a: 'autopilot', e: 'emergency', t: 'translate', r: 'reset' };
    const onKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShortcutsOpen((s) => !s);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === 'j') setPref({ judge: !prefs.judge });
        else if (keys[k]) {
          e.preventDefault();
          demoAction(keys[k]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prefs.judge]);

  const out = () => {
    closeSocket();
    logout();
    nav('/');
  };

  const linkCls = ({ isActive }) => `relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'text-primary' : 'text-muted hover:text-ink'}`;

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[60] focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-on-primary">Skip to content</a>
      <header className="no-print sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
          <Link to="/" aria-label="ZeroSignal home"><Logo /></Link>
          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Main">
            {links.map(([to, label, Icon]) => (
              <NavLink key={to} to={to} className={linkCls}>
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="zs-nav-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 -z-10 rounded-lg bg-primary/15"
                        aria-hidden
                      />
                    )}
                    <Icon size={16} aria-hidden /> {label}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            {!isInstalled && (
              <button
                type="button"
                onClick={triggerInstall}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-primary/40 bg-primary/10 px-2.5 text-xs font-semibold text-primary transition hover:bg-primary/15 md:hidden"
              >
                <Download size={14} aria-hidden />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}
            <button type="button" onClick={themedReload} aria-label="Reload app" className="pwa-only rounded-lg border border-line p-1.5 text-muted"><RotateCw size={18} aria-hidden /></button>
            <span className="hidden md:inline-flex"><ThemeToggle /></span>
            <button type="button" aria-pressed={prefs.a11y} onClick={() => setPref({ a11y: !prefs.a11y })} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium ${prefs.a11y ? 'border-primary text-primary' : 'border-line text-muted hover:text-ink'}`} title="Larger text and high contrast">
              <Accessibility size={15} aria-hidden /> <span className="hidden sm:inline">Easy read</span>
            </button>
            <button type="button" onClick={() => setPalette(true)} className="hidden items-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted hover:text-ink xl:inline-flex" aria-label="Open command palette"><kbd>Ctrl K</kbd></button>
            <button type="button" onClick={() => setShortcutsOpen(true)} className="hidden items-center justify-center rounded-lg border border-line p-1.5 text-muted hover:text-ink lg:inline-flex" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)"><Keyboard size={15} aria-hidden /></button>
            <span className="hidden whitespace-nowrap text-xs text-muted 2xl:inline">{user?.name} · {user?.role}</span>
            <button type="button" onClick={out} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted hover:text-ink"><LogOut size={15} aria-hidden /> <span className="hidden sm:inline">Sign out</span></button>
            <NavLink to="/settings" aria-label="Settings" className="rounded-lg border border-line p-1.5 text-muted md:hidden"><Settings size={18} aria-hidden /></NavLink>
          </div>
        </div>
      </header>
      <RelayStatusBanner />
      {shouldUseSseTransport() && ['/dashboard', '/demo'].includes(location.pathname) && (
        <p className="no-print border-b border-line px-4 py-1.5 text-center text-xs text-warning">Network conditions, SMS and mesh relay are SIMULATED. Updates arrive every few seconds.</p>
      )}
      <main id="main" className="mx-auto max-w-7xl px-4 py-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-5">
        <motion.div
            key={location.pathname}
            variants={pageVariants}
            initial="initial"
            animate="animate"
          >
            <Outlet />
          </motion.div>
      </main>
      <nav
        aria-label="Mobile quick navigation"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-stretch justify-around px-1 py-1">
          {links.slice(0, 5).map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `relative flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium transition-colors ${
                  isActive ? 'text-primary' : 'text-muted hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="zs-mobile-nav-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 -z-10 rounded-lg bg-primary/15"
                      aria-hidden
                    />
                  )}
                  <Icon size={17} aria-hidden />
                  <span className="truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      {prefs.judge && <JudgeHUD />}
    </div>
  );
}
