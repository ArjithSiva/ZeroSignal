// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { pwaInstallStore } from '../src/lib/pwa.js';

vi.mock('../src/context/authContextValue.js', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Test Receiver', role: 'receiver' },
    logout: vi.fn(),
  }),
  homeFor: () => '/receiver',
}));

import LandingNav from '../src/components/landing/LandingNav.jsx';
import Layout from '../src/components/Layout.jsx';
import Landing from '../src/pages/Landing.jsx';
import PwaManager from '../src/components/PwaManager.jsx';

vi.mock('../src/components/QualityPlayer.jsx', () => ({
  default: () => <div data-testid="mock-quality-player" />,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
if (!globalThis.IntersectionObserver) {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

function mount(node) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(node);
  });
  return {
    container,
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

const findButton = (container, pattern) =>
  [...container.querySelectorAll('button')].find((b) => pattern.test(b.textContent || ''));

describe('Phase 12A: PWA Install UX components', () => {
  beforeEach(() => {
    pwaInstallStore.resetForTests({ installed: false, nextPlatform: 'ios-safari', dismissed: false });
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders Install button in LandingNav when not installed and hides it once installed', () => {
    const view = mount(
      <MemoryRouter>
        <LandingNav />
      </MemoryRouter>,
    );
    expect(findButton(view.container, /install/i)).toBeTruthy();

    act(() => {
      pwaInstallStore.markInstalled();
    });
    expect(findButton(view.container, /install/i)).toBeUndefined();
    view.unmount();
  });

  it('renders Install button in authenticated Layout when not installed and hides it once installed', () => {
    const view = mount(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>,
    );
    expect(findButton(view.container, /install/i)).toBeTruthy();

    act(() => {
      pwaInstallStore.markInstalled();
    });
    expect(findButton(view.container, /install/i)).toBeUndefined();
    view.unmount();
  });

  it('opens iOS Safari install bottom sheet from Landing and closes on Escape', () => {
    const view = mount(
      <MemoryRouter>
        <Landing />
        <PwaManager />
      </MemoryRouter>,
    );

    const installBtn = findButton(view.container, /install app/i);
    expect(installBtn).toBeTruthy();

    act(() => {
      installBtn.click();
    });
    const dialog = view.container.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toMatch(/Install ZeroSignal on iOS/i);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(pwaInstallStore.getSnapshot().guideOpen).toBe(false);
    view.unmount();
  });

  it('fires native beforeinstallprompt and hides Install controls when accepted', async () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    const installEvent = { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) };
    pwaInstallStore.resetForTests({ installed: false, nextPlatform: 'android-chromium', installEvent });

    const view = mount(
      <MemoryRouter>
        <LandingNav />
        <PwaManager />
      </MemoryRouter>,
    );

    const installBtn = findButton(view.container, /^install$/i);
    expect(installBtn).toBeTruthy();

    await act(async () => {
      installBtn.click();
      await Promise.resolve();
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(pwaInstallStore.getSnapshot().installed).toBe(true);
    expect(findButton(view.container, /^install$/i)).toBeUndefined();
    view.unmount();
  });

  it('completely hides Hero install CTA and PWA strip when appinstalled fires', () => {
    const view = mount(
      <MemoryRouter>
        <Landing />
        <PwaManager />
      </MemoryRouter>,
    );

    expect(findButton(view.container, /install app/i)).toBeTruthy();
    expect(view.container.textContent).toMatch(/Ready for dead zones/i);

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(findButton(view.container, /install app/i)).toBeUndefined();
    expect(view.container.textContent).not.toMatch(/Ready for dead zones/i);
    view.unmount();
  });
});
