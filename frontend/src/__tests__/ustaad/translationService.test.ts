// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  configureTranslation,
  contentKey,
  isTranslationUnavailable,
  resetTranslationBreaker,
  resetTranslationForTests,
  translateText,
} from '../../ustaad/services/translationService';
import { createMemoryCacheRepo } from '../../ustaad/services/storage/memoryRepo';
import { translationKey } from '../../ustaad/services/storage/types';

const ok = (translated: string) => new Response(JSON.stringify({ translated }), { status: 200 });
/** A translator that prefixes text and keeps placeholders. */
const prefixing = () =>
  vi.fn(async (_url: unknown, init?: RequestInit) => ok(`HI: ${JSON.parse(String(init?.body)).text}`));

let cache = createMemoryCacheRepo();
beforeEach(() => {
  resetTranslationForTests();
  cache = createMemoryCacheRepo();
  configureTranslation({ cache: async () => cache, retryDelayMs: 1, isOnline: () => true });
});

describe('translateText', () => {
  it('sends protected text and restores code and pins unchanged', async () => {
    const f = prefixing();
    configureTranslation({ fetchImpl: f as unknown as typeof fetch });
    const r = await translateText('Connect 5V to pin 13 with digitalWrite(13, HIGH).', 'hi-IN');
    expect(r.source).toBe('network');
    expect(r.text).toBe('HI: Connect 5V to pin 13 with digitalWrite(13, HIGH).');
    const sent = JSON.parse(String(f.mock.calls[0][1]?.body)).text as string;
    expect(sent).not.toMatch(/5V|digitalWrite|13/);
    expect(sent).toContain('\u27E6');
  });

  it('does not translate English and sends nothing for empty text', async () => {
    const f = prefixing();
    configureTranslation({ fetchImpl: f as unknown as typeof fetch });
    expect((await translateText('Hello', 'en-IN')).source).toBe('original');
    expect((await translateText('   ', 'ta-IN')).source).toBe('original');
    expect(f).not.toHaveBeenCalled();
  });

  it('a cache hit makes no request, and a stored translation survives a new session', async () => {
    const f = prefixing();
    configureTranslation({ fetchImpl: f as unknown as typeof fetch });
    const key = translationKey('l2', 1, 'content', 'ta-IN', 1);
    await translateText('Wire the LED.', 'ta-IN', { key });
    expect(f).toHaveBeenCalledTimes(1);
    expect((await cache.get(key))?.text).toBe('HI: Wire the LED.');
    // New page session: memory is empty, IndexedDB (here the memory repo) still has it.
    const stored = await cache.get(key);
    resetTranslationForTests();
    configureTranslation({ cache: async () => cache, fetchImpl: f as unknown as typeof fetch });
    const again = await translateText('Wire the LED.', 'ta-IN', { key });
    expect(again).toMatchObject({ source: 'cache', text: stored?.text });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('misses when the content version changes', async () => {
    const f = prefixing();
    configureTranslation({ fetchImpl: f as unknown as typeof fetch });
    await translateText('Wire the LED.', 'ta-IN', { key: translationKey('l2', 1, 'content', 'ta-IN', 1) });
    const r = await translateText('Wire the LED.', 'ta-IN', { key: translationKey('l2', 1, 'content', 'ta-IN', 2) });
    expect(r.source).toBe('network');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failure and returns English with an error', async () => {
    const bad = vi.fn(async () => new Response(JSON.stringify({ translated: 'x', error: 'upstream' }), { status: 200 }));
    configureTranslation({ fetchImpl: bad as unknown as typeof fetch });
    const r = await translateText('Wire the LED.', 'hi-IN');
    expect(r).toMatchObject({ source: 'fallback', error: 'unavailable', text: 'Wire the LED.' });
    expect(await cache.get(contentKey('Wire the LED.', 'hi-IN'))).toBeUndefined();
    // After the retry action the next call asks again and can succeed.
    resetTranslationBreaker();
    configureTranslation({ fetchImpl: prefixing() as unknown as typeof fetch });
    expect((await translateText('Wire the LED.', 'hi-IN')).source).toBe('network');
  });

  it('opens the breaker after a provider failure: no further requests until retry', async () => {
    const bad = vi.fn(async () => new Response('{}', { status: 402 }));
    configureTranslation({ fetchImpl: bad as unknown as typeof fetch });
    await translateText('One.', 'hi-IN');
    expect(isTranslationUnavailable()).toBe(true);
    const r = await translateText('Two.', 'hi-IN');
    expect(r).toMatchObject({ source: 'fallback', error: 'unavailable' });
    expect(bad).toHaveBeenCalledTimes(1);
  });

  it('retries once after a network error', async () => {
    let n = 0;
    const flaky = vi.fn(async (_u: unknown, init?: RequestInit) => {
      if (n++ === 0) throw new TypeError('network down');
      return ok(`HI: ${JSON.parse(String(init?.body)).text}`);
    });
    configureTranslation({ fetchImpl: flaky as unknown as typeof fetch });
    const r = await translateText('Wire the LED.', 'ta-IN');
    expect(r.source).toBe('network');
    expect(flaky).toHaveBeenCalledTimes(2);
  });

  it('shares one request between identical in-flight calls', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = vi.fn(async (_u: unknown, init?: RequestInit) => {
      await gate;
      return ok(`HI: ${JSON.parse(String(init?.body)).text}`);
    });
    configureTranslation({ fetchImpl: slow as unknown as typeof fetch });
    const a = translateText('Wire the LED.', 'hi-IN');
    const b = translateText('Wire the LED.', 'hi-IN');
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    release();
    const [ra, rb] = await Promise.all([a, b]);
    expect(slow).toHaveBeenCalledTimes(1);
    expect(ra.text).toBe(rb.text);
  });

  it('aborts the request only when every caller has aborted', async () => {
    let seen: AbortSignal | undefined;
    const hang = vi.fn((_u: unknown, init?: RequestInit) => {
      seen = init?.signal as AbortSignal;
      return new Promise<Response>((_res, rej) => seen!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))));
    });
    configureTranslation({ fetchImpl: hang as unknown as typeof fetch });
    const c1 = new AbortController();
    const c2 = new AbortController();
    const a = translateText('Wire the LED.', 'hi-IN', { signal: c1.signal });
    const b = translateText('Wire the LED.', 'hi-IN', { signal: c2.signal });
    await vi.waitFor(() => expect(hang).toHaveBeenCalled());
    c1.abort();
    expect((await a).error).toBe('aborted');
    expect(seen?.aborted).toBe(false);
    c2.abort();
    expect((await b).error).toBe('aborted');
    expect(seen?.aborted).toBe(true);
  });

  it('shows English for a segment whose protected token was lost, and does not cache it', async () => {
    const dropper = vi.fn(async () => ok('translated without tokens'));
    configureTranslation({ fetchImpl: dropper as unknown as typeof fetch });
    const text = 'Call digitalWrite(13, HIGH) now.';
    const r = await translateText(text, 'hi-IN');
    expect(r.text).toBe(text);
    expect(r.partial).toBe(true);
    expect(await cache.get(contentKey(text, 'hi-IN'))).toBeUndefined();
  });

  it('does not call the network while offline', async () => {
    const f = prefixing();
    configureTranslation({ fetchImpl: f as unknown as typeof fetch, isOnline: () => false });
    const r = await translateText('Wire the LED.', 'hi-IN');
    expect(r).toMatchObject({ source: 'fallback', error: 'offline' });
    expect(f).not.toHaveBeenCalled();
  });
});
