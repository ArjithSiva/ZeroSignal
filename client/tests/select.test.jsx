import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, computeInstantTier, signalHealthScore } from '@zerosignal/shared';
import Select from '../src/components/Select.jsx';
import { NETWORK_PRESETS, buildMetrics, kbpsToPos, posToKbps } from '../src/components/NetworkControls.jsx';

const LANG_OPTIONS = [
  { value: 'en', label: 'English (English)' },
  { value: 'ta', label: 'தமிழ் (Tamil)' },
  { value: 'hi', label: 'हिन्दी (Hindi)' },
  { value: 'te', label: 'తెలుగు (Telugu)' },
];

describe('Select component', () => {
  let container;
  let root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  async function renderSelect(props) {
    await act(async () => {
      root.render(createElement(Select, props));
    });
    return container.querySelector('button[aria-haspopup="listbox"]');
  }

  it('opens listbox, renders Indic labels, selects an option, and closes', async () => {
    const onChange = vi.fn();
    const trigger = await renderSelect({
      id: 'lang-select',
      value: 'en',
      onChange,
      options: LANG_OPTIONS,
    });

    expect(trigger.textContent).toContain('English (English)');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    await act(async () => {
      trigger.click();
    });

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const options = [...container.querySelectorAll('[role="option"]')];
    expect(options).toHaveLength(4);
    expect(options[1].textContent).toContain('தமிழ் (Tamil)');
    expect(options[0].getAttribute('aria-selected')).toBe('true');

    await act(async () => {
      options[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });

    expect(onChange).toHaveBeenCalledWith('ta');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('supports ArrowDown, ArrowUp, Enter, and Escape keyboard navigation', async () => {
    const onChange = vi.fn();
    const trigger = await renderSelect({
      value: 'en',
      onChange,
      options: LANG_OPTIONS,
      ariaLabel: 'Alert language',
    });

    // Open with ArrowDown
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    // Escape closes without changing value
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(onChange).not.toHaveBeenCalled();

    // Open again, ArrowDown twice (en -> ta -> hi), Enter selects 'hi'
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith('hi');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('respects disabled state and does not open listbox', async () => {
    const onChange = vi.fn();
    const trigger = await renderSelect({
      value: 'en',
      onChange,
      options: LANG_OPTIONS,
      disabled: true,
    });

    expect(trigger.disabled).toBe(true);
    await act(async () => {
      trigger.click();
    });
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('NetworkControls shared helpers', () => {
  it('maps presets consistently through @zerosignal/shared tier and health evaluators', () => {
    const offline = NETWORK_PRESETS.find((p) => p.id === 'offline');
    const offlineMetrics = buildMetrics(offline.bw, offline.loss, offline.lat);
    expect(offlineMetrics.online).toBe(false);
    expect(computeInstantTier(offlineMetrics, DEFAULT_CONFIG).tier).toBe('CACHED');

    const fiber = NETWORK_PRESETS.find((p) => p.id === 'fiber');
    const fiberMetrics = buildMetrics(fiber.bw, fiber.loss, fiber.lat);
    expect(fiberMetrics.online).toBe(true);
    expect(computeInstantTier(fiberMetrics, DEFAULT_CONFIG).tier).toBe('720p');
    expect(signalHealthScore(fiberMetrics).score).toBeGreaterThan(85);

    expect(posToKbps(0)).toBe(0);
    expect(kbpsToPos(0)).toBe(0);
    expect(posToKbps(100)).toBe(12000);
  });
});
