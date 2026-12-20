// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../src/context/authContextValue.js', () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
  homeFor: () => '/receiver',
}));

vi.mock('../src/components/QualityPlayer.jsx', () => ({
  default: () => <div data-testid="mock-quality-player" />,
}));

import Landing from '../src/pages/Landing.jsx';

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

describe('Phase 13A: Expanded Landing Hero sections', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('switches languages across EN/TA/ML and shows offline vs online labels', () => {
    const view = mount(<MemoryRouter><Landing /></MemoryRouter>);

    expect(view.container.textContent).toMatch(/Bundled offline pack/i);
    const mlBtn = findButton(view.container, /ml.*മലയാളം/i);
    expect(mlBtn).toBeTruthy();

    act(() => mlBtn.click());
    expect(view.container.textContent).toMatch(/Online via Bhashini NMT\/TTS/i);
    view.unmount();
  });

  it('flips Ed25519 tamper sandbox from Verified to Tampered on edit and restores on Reset', async () => {
    const view = mount(<MemoryRouter><Landing /></MemoryRouter>);
    await act(async () => {
      await Promise.resolve();
    });

    const textarea = view.container.querySelector('textarea[aria-label="Signed alert headline"]');
    expect(textarea).toBeTruthy();
    expect(view.container.textContent).toMatch(/Verified/i);

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(textarea, 'TAMPERED ALL CLEAR');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
    });
    expect(view.container.textContent).toMatch(/Tampered/i);

    const resetBtn = findButton(view.container, /Reset payload/i);
    await act(async () => {
      resetBtn.click();
      await Promise.resolve();
    });
    expect(view.container.textContent).toMatch(/Verified/i);
    view.unmount();
  });

  it('updates tier payload breakdown and shifts active failover route on outage toggle', () => {
    const view = mount(<MemoryRouter><Landing /></MemoryRouter>);

    const textTierBtn = findButton(view.container, /<1 KB Text/i);
    act(() => textTierBtn.click());
    expect(view.container.textContent).toMatch(/≤ 900 bytes/i);
    expect(view.container.textContent).toMatch(/hazard photo suppressed/i);

    const aiSection = view.container.querySelector('[data-testid="ai-failover-chain"]');
    expect(aiSection.textContent).toMatch(/Active:\s*Bhashini NMT\/TTS/i);

    const bhashiniToggle = findButton(aiSection, /Bhashini NMT\/TTS/i);
    act(() => bhashiniToggle.click());
    expect(aiSection.textContent).toMatch(/Active:\s*Groq LLM/i);
    view.unmount();
  });

  it('toggles Engineering FAQ accordion aria-expanded', () => {
    const view = mount(<MemoryRouter><Landing /></MemoryRouter>);

    const firstFaq = findButton(view.container, /Why Ed25519 signatures/i);
    expect(firstFaq.getAttribute('aria-expanded')).toBe('true');

    act(() => firstFaq.click());
    expect(firstFaq.getAttribute('aria-expanded')).toBe('false');

    const secondFaq = findButton(view.container, /Survival Mode/i);
    act(() => secondFaq.click());
    expect(secondFaq.getAttribute('aria-expanded')).toBe('true');
    view.unmount();
  });
});
