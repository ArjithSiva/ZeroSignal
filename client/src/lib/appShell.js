/** App-like behaviour for the installed PWA. The browser site keeps zoom and long-press. */
/** Saves the screens already opened, so they also open offline. */
function keepVisitedScreens() {
  const send = () => navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: 'CACHE_ASSETS', urls: performance.getEntriesByType('resource').map((x) => x.name) }));
  setTimeout(send, 5000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && send());
}

export function themedReload() {
  const el = document.createElement('div');
  el.className = 'reload-screen';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Reloading');
  el.innerHTML = '<i></i><i></i><i></i>';
  document.body.append(el);
  setTimeout(() => window.location.reload(), 600);
}

export function initAppShell() {
  keepVisitedScreens();
  if (!window.matchMedia?.('(display-mode: standalone)').matches && !navigator.standalone) return;
  document.documentElement.dataset.standalone = '';
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
  // Ask Chrome not to offer saved data on ordinary fields. Sign-in fields keep autofill.
  document.addEventListener('focusin', (e) => {
    if (e.target.matches?.('input, textarea') && !/username|password|one-time-code|email/.test(e.target.autocomplete || '') && e.target.type !== 'password') e.target.setAttribute('autocomplete', 'off');
  });
  const stop = (e) => e.preventDefault();
  document.addEventListener('gesturestart', stop);
  document.addEventListener('touchmove', (e) => e.touches.length > 1 && e.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (e) => !e.target.closest('input, textarea') && e.preventDefault());
}
