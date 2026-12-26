// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useReducedMotion } from '../../ustaad/hooks/useReducedMotion';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mockMatchMedia(initial: boolean) {
  let listener: ((e: MediaQueryListEvent) => void) | null = null;
  const mql = {
    matches: initial,
    addEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => { listener = cb; },
    removeEventListener: () => { listener = null; },
  };
  window.matchMedia = (() => mql) as unknown as typeof window.matchMedia;
  return {
    fire: (m: boolean) => { mql.matches = m; listener?.({ matches: m } as MediaQueryListEvent); },
    hasListener: () => listener !== null,
  };
}

function mount() {
  const el = document.createElement('div');
  const root = createRoot(el);
  function Probe() {
    return <span>{String(useReducedMotion())}</span>;
  }
  act(() => root.render(<Probe />));
  return { text: () => el.textContent, unmount: () => act(() => root.unmount()) };
}

describe('useReducedMotion', () => {
  const original = window.matchMedia;
  afterEach(() => { window.matchMedia = original; });

  it('returns the initial preference', () => {
    mockMatchMedia(true);
    const m = mount();
    expect(m.text()).toBe('true');
    m.unmount();
  });

  it('updates on change and unsubscribes on unmount', () => {
    const mm = mockMatchMedia(false);
    const m = mount();
    expect(m.text()).toBe('false');
    act(() => mm.fire(true));
    expect(m.text()).toBe('true');
    m.unmount();
    expect(mm.hasListener()).toBe(false);
  });

  it('is false when matchMedia is unavailable', () => {
    // @ts-expect-error simulate missing API
    window.matchMedia = undefined;
    const m = mount();
    expect(m.text()).toBe('false');
    m.unmount();
  });
});
