// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { pwaInstallStore } from '../src/lib/pwa.js';

vi.mock('../src/context/authContextValue.js', () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
  homeFor: () => '/receiver',
}));

vi.mock('../src/components/QualityPlayer.jsx', () => ({
  default: () => <div data-testid="mock-quality-player" />,
}));

import Landing from '../src/pages/Landing.jsx';
import PwaManager from '../src/components/PwaManager.jsx';
import MultilingualTamperShowcase from '../src/components/landing/MultilingualTamperShowcase.jsx';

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

describe('Phase 13B: Motion gate, speech cancel, and draggable bottom sheet', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.survival;
    pwaInstallStore.resetForTests({ installed: false, nextPlatform: 'android-chromium', dismissed: false });
  });

  afterEach(() => {
    delete document.documentElement.dataset.survival;
    delete window.speechSynthesis;
    document.body.innerHTML = '';
  });

  it('hides the Hero scroll progress bar when Survival Mode is toggled on', async () => {
    const view = mount(<MemoryRouter><Landing /></MemoryRouter>);
    expect(view.container.querySelector('[data-testid="hero-scroll-progress"]')).toBeTruthy();

    await act(async () => {
      document.documentElement.dataset.survival = 'on';
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(view.container.querySelector('[data-testid="hero-scroll-progress"]')).toBeNull();
    view.unmount();
  });

  it('calls speechSynthesis.cancel() when switching languages and on unmount', () => {
    const cancel = vi.fn();
    window.speechSynthesis = { cancel, speak: vi.fn() };

    const view = mount(<MultilingualTamperShowcase />);
    const taBtn = findButton(view.container, /ta.*தமிழ்/i);
    expect(taBtn).toBeTruthy();

    act(() => taBtn.click());
    expect(cancel).toHaveBeenCalledTimes(1);

    view.unmount();
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it('keeps PwaManager Install Guide bottom sheet accessible and dismissible under Survival Mode', () => {
    document.documentElement.dataset.survival = 'on';
    const view = mount(<PwaManager />);

    act(() => {
      pwaInstallStore.openGuide();
    });
    const dialog = view.container.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(pwaInstallStore.getSnapshot().guideOpen).toBe(false);
    view.unmount();
  });
});
