// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStepTranslation } from '../../ustaad/hooks/useStepTranslation';
import { ustaadI18n } from '../../ustaad/i18n/instance';
import { configureTranslation, resetTranslationForTests } from '../../ustaad/services/translationService';
import { createMemoryCacheRepo } from '../../ustaad/services/storage/memoryRepo';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Minimal renderHook: the hook runs in a real React root. */
const roots = new Set<Root>();
function renderHook<T>(hook: () => T) {
  const result = { current: undefined as unknown as T };
  function Probe() {
    result.current = hook();
    return null;
  }
  const root = createRoot(document.createElement('div'));
  roots.add(root);
  act(() => root.render(<Probe />));
  return { result, unmount: () => {
    if (roots.delete(root)) act(() => root.unmount());
  } };
}
async function waitFor(check: () => void, ms = 2000): Promise<void> {
  const end = Date.now() + ms;
  for (;;) {
    try {
      check();
      return;
    } catch (e) {
      if (Date.now() > end) throw e;
      await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    }
  }
}
const input = { lessonId: 'l999', contentVersion: 1, step: 0, heading: 'Wire the LED', content: 'Connect 5V to the LED.' };
const prefixing = () =>
  vi.fn(async (_u: unknown, init?: RequestInit) => new Response(JSON.stringify({ translated: `TA: ${JSON.parse(String(init?.body)).text}` })));

beforeEach(async () => {
  resetTranslationForTests();
  const cache = createMemoryCacheRepo();
  configureTranslation({ cache: async () => cache, isOnline: () => true, retryDelayMs: 1 });
  await act(async () => { await ustaadI18n.changeLanguage('ta'); });
});
afterEach(async () => {
  // Release subscriptions before changing the shared language for the next test.
  act(() => { for (const root of roots) root.unmount(); });
  roots.clear();
  await act(async () => { await ustaadI18n.changeLanguage('en'); });
});

describe('useStepTranslation', () => {
  it('shows English while loading, then the translation, keeping 5V unchanged', async () => {
    const f = prefixing();
    configureTranslation({ fetchImpl: f as unknown as typeof fetch });
    const { result } = renderHook(() => useStepTranslation(input));
    expect(result.current.status).toBe('loading');
    expect(result.current.content).toBe(input.content);
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(result.current.heading).toBe('TA: Wire the LED');
    expect(result.current.content).toBe('TA: Connect 5V to the LED.');
  });

  it('a second visit shows the text immediately and makes no request', async () => {
    const f = prefixing();
    configureTranslation({ fetchImpl: f as unknown as typeof fetch });
    const first = renderHook(() => useStepTranslation(input));
    await waitFor(() => expect(first.result.current.status).toBe('done'));
    first.unmount();
    const calls = f.mock.calls.length;
    const second = renderHook(() => useStepTranslation(input));
    expect(second.result.current.status).toBe('done');
    expect(second.result.current.heading).toBe('TA: Wire the LED');
    expect(f.mock.calls.length).toBe(calls);
  });

  it('falls back to English with a retry that works once the provider is back', async () => {
    configureTranslation({ fetchImpl: vi.fn(async () => new Response('{}', { status: 503 })) as unknown as typeof fetch });
    const { result } = renderHook(() => useStepTranslation(input));
    await waitFor(() => expect(result.current.status).toBe('fallback'));
    expect(result.current.content).toBe(input.content);
    configureTranslation({ fetchImpl: prefixing() as unknown as typeof fetch });
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(result.current.content).toBe('TA: Connect 5V to the LED.');
  });

  it('shows bundled Module 1 text at once with no request, even when the provider is down', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 503 }));
    configureTranslation({ fetchImpl: f as unknown as typeof fetch });
    const { result } = renderHook(() =>
      useStepTranslation({ lessonId: 'l1', contentVersion: 1, step: 0, heading: 'What is an LED?', content: 'An LED emits light.' }),
    );
    expect(result.current.status).toBe('done');
    expect(result.current.heading).toBe('LED என்றால் என்ன?');
    expect(f).not.toHaveBeenCalled();
  });
  it('is idle and untouched in English', async () => {
    await act(async () => { await ustaadI18n.changeLanguage('en'); });
    const f = prefixing();
    configureTranslation({ fetchImpl: f as unknown as typeof fetch });
    const { result } = renderHook(() => useStepTranslation(input));
    expect(result.current).toMatchObject({ status: 'idle', heading: input.heading, content: input.content });
    expect(f).not.toHaveBeenCalled();
  });
});
