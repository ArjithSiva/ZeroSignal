import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from './authContextValue.js';
import { api, authEvents, errorMessage, refreshSession, tokenStore, wakeServer } from '../lib/api.js';
import { closeSocket } from '../lib/socket.js';
import { purgeRuntimeCaches } from '../lib/pwa.js';


/** @typedef {{ id: string, name: string, email: string, role: 'admin'|'broadcaster'|'receiver', preferredLanguage: string, theme: string|null, twoFactorEnabled: boolean, twoFactorAvailable: boolean }} User */

const REFRESH_EARLY_MS = 60_000;

// Basic profile (no email or token) so the app can still open offline.
const PROFILE = 'zerosignal.profile';
const readProfile = () => { try { return JSON.parse(localStorage.getItem(PROFILE)); } catch { return null; } };
const writeProfile = (u) => {
  try {
    if (u) localStorage.setItem(PROFILE, JSON.stringify({ id: u.id, name: u.name, role: u.role, preferredLanguage: u.preferredLanguage }));
    else localStorage.removeItem(PROFILE);
  } catch { /* storage blocked */ }
};

export function AuthProvider({ children }) {
  const offlineProfile = tokenStore.hasHint() && typeof navigator !== 'undefined' && !navigator.onLine ? readProfile() : null;
  const [user, setUser] = useState(offlineProfile);
  const [loading, setLoading] = useState(tokenStore.hasHint() && !offlineProfile);
  const timer = useRef(null);

  const clearLocal = useCallback(() => {
    clearTimeout(timer.current);
    tokenStore.clear();
    writeProfile(null);
    closeSocket();
    purgeRuntimeCaches();
    setUser(null);
  }, []);

  // Keep the access token fresh while the app is open.
  const scheduleRef = useRef(null);
  const schedule = useCallback(() => {
    clearTimeout(timer.current);
    const exp = tokenStore.expiresAt();
    if (!exp) return;
    const wait = Math.max(5_000, exp - Date.now() - REFRESH_EARLY_MS);
    timer.current = setTimeout(async () => {
      try {
        await refreshSession();
        scheduleRef.current?.();
      } catch (e) {
        if (e.response?.status === 401) clearLocal();
        else timer.current = setTimeout(() => scheduleRef.current?.(), 15_000); // offline or server asleep: try again shortly
      }
    }, wait);
  }, [clearLocal]);
  useEffect(() => {
    scheduleRef.current = schedule;
  }, [schedule]);

  const prevUserId = useRef(null);
  const accept = useCallback(
    ({ token, expiresAt, user: u }) => {
      if (prevUserId.current && u?.id && prevUserId.current !== u.id) {
        purgeRuntimeCaches();
      }
      prevUserId.current = u?.id ?? null;
      tokenStore.set(token, expiresAt);
      writeProfile(u);
      setUser(u);
      schedule();
      return u;
    },
    [schedule],
  );

  // Restore the session from the refresh cookie (only if this browser has signed in before).
  useEffect(() => {
    if (!tokenStore.hasHint()) return undefined;
    let alive = true;
    if (!navigator.onLine && readProfile()) {
      const back = () => refreshSession().then((d) => alive && accept(d)).catch(() => {});
      window.addEventListener('online', back, { once: true });
      return () => {
        alive = false;
        window.removeEventListener('online', back);
      };
    }
    (async () => {
      try {
        await wakeServer({ maxMs: 90_000 }); // a sleeping free-tier host takes a while; do not mistake that for "signed out"
        const data = await refreshSession();
        if (alive) accept(data);
      } catch (e) {
        if (e.response?.status === 401) {
          tokenStore.clear();
          writeProfile(null);
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [accept]);

  useEffect(() => {
    const onExpired = () => clearLocal();
    authEvents.addEventListener('expired', onExpired);
    return () => authEvents.removeEventListener('expired', onExpired);
  }, [clearLocal]);

  // Another tab signed out (the hint disappears): follow it.
  useEffect(() => {
    const onStorage = (e) => e.key === 'zerosignal.session' && e.newValue == null && user && clearLocal();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [user, clearLocal]);

  const login = useCallback(async (email, password, totp) => accept((await api.post('/auth/login', { email, password, ...(totp ? { totp } : {}) })).data), [accept]);
  const register = useCallback(async (body) => accept((await api.post('/auth/register', body)).data), [accept]);
  const completeInvite = useCallback(async (token, newPassword) => accept((await api.post('/auth/setup-account', { token, newPassword })).data), [accept]);
  const changePassword = useCallback(async (currentPassword, newPassword) => accept((await api.post('/auth/change-password', { currentPassword, newPassword })).data), [accept]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {}, { headers: { 'X-ZS-CSRF': '1' } });
    } catch {
      /* the cookie may already be gone; signing out locally is what matters */
    }
    clearLocal();
  }, [clearLocal]);

  const logoutEverywhere = useCallback(async () => {
    await api.post('/auth/logout-all');
    clearLocal();
  }, [clearLocal]);

  const value = useMemo(
    () => ({ user, loading, login, register, completeInvite, changePassword, logout, logoutEverywhere, setUser, errorMessage }),
    [user, loading, login, register, completeInvite, changePassword, logout, logoutEverywhere],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
