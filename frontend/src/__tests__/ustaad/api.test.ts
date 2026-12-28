// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiError,
  chat,
  configureApi,
  health,
  isAborted,
  resetApiForTests,
  scoreQuiz,
  stt,
  translate,
  tts,
} from '../../ustaad/services/api';
import { getAiStatus, resetAiStatusForTests } from '../../ustaad/services/aiStatusStore';
import { ensureAiStatus, recheckAiStatus, resetAiStatusServiceForTests } from '../../ustaad/services/aiStatus';

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

function stubFetch(impl: (url: string, init: RequestInit) => Promise<Response>) {
  const f = vi.fn(impl);
  configureApi({ fetch: f as unknown as typeof fetch, isOnline: () => true, retryDelayMs: 1 });
  return f;
}
const caught = async (p: Promise<unknown>): Promise<AiError> => {
  try { await p; } catch (e) { return e as AiError; }
  throw new Error('expected a rejection');
};

beforeEach(() => { resetApiForTests(); resetAiStatusForTests(); resetAiStatusServiceForTests(); });
afterEach(() => { vi.useRealTimers(); });

describe('error mapping', () => {
  it('402 is unavailable (insufficient_credits), not retryable, and marks the status', async () => {
    const f = stubFetch(async () => json(402, {}));
    const e = await caught(translate('Hi', 'hi-IN'));
    expect(e).toMatchObject({ kind: 'unavailable', code: 'insufficient_credits', retryable: false });
    expect(f).toHaveBeenCalledTimes(1);
    expect(getAiStatus()).toEqual({ state: 'unavailable', reason: 'insufficient_credits' });
  });

  it('the backend 503 provider_unavailable body keeps its code and retryable flag', async () => {
    stubFetch(async () => json(503, { error: 'provider_unavailable', code: 'auth', retryable: false }));
    expect(await caught(chat({ message: 'x', lang: 'en-IN' }))).toMatchObject({ kind: 'unavailable', code: 'auth', retryable: false });
    expect(getAiStatus()).toEqual({ state: 'unavailable', reason: 'auth' });
  });

  it('429 is rateLimited with retryAfterSeconds from the header, and blocks AI until the wait is over', async () => {
    stubFetch(async () => json(429, { error: 'rate_limited', code: 'too_many_requests', retryable: true }, { 'Retry-After': '12' }));
    const e = await caught(chat({ message: 'x', lang: 'en-IN' }));
    expect(e).toMatchObject({ kind: 'rateLimited', code: 'too_many_requests', retryable: true, retryAfterSeconds: 12 });
    expect(getAiStatus()).toMatchObject({ state: 'unavailable', reason: 'rate_limited' });
  });

  it('504 is a timeout', async () => {
    stubFetch(async () => json(504, { error: 'timeout', code: 'timeout', retryable: true }));
    expect(await caught(chat({ message: 'x', lang: 'en-IN' }))).toMatchObject({ kind: 'timeout', retryable: true });
  });

  it('422, 413 and 415 are invalid and not retryable', async () => {
    for (const status of [422, 413, 415]) {
      const f = stubFetch(async () => json(status, { error: 'invalid_request' }));
      expect(await caught(scoreQuiz({ question: '', answer: '', expected_keywords: [] }))).toMatchObject({ kind: 'invalid', retryable: false });
      expect(f).toHaveBeenCalledTimes(1);
    }
  });

  it('an unexpected 500 is a server error', async () => {
    stubFetch(async () => new Response('boom', { status: 500 }));
    expect(await caught(chat({ message: 'x', lang: 'en-IN' }))).toMatchObject({ kind: 'server' });
  });
});

describe('network failures and retry', () => {
  it('retries an idempotent call once, then reports offline (network)', async () => {
    const f = stubFetch(async () => { throw new TypeError('network down'); });
    const e = await caught(translate('Hi', 'ta-IN'));
    expect(e).toMatchObject({ kind: 'offline', code: 'network' });
    expect(f).toHaveBeenCalledTimes(2);
    expect(getAiStatus()).toEqual({ state: 'unavailable', reason: 'network' });
  });

  it('returns the result when the single retry succeeds', async () => {
    let n = 0;
    const f = stubFetch(async () => {
      if (n++ === 0) throw new TypeError('blip');
      return json(200, { translated: 'नमस्ते' });
    });
    expect(await translate('Hi', 'hi-IN')).toBe('नमस्ते');
    expect(f).toHaveBeenCalledTimes(2);
    expect(getAiStatus().state).toBe('available');
  });

  it('does not retry chat (not idempotent)', async () => {
    const f = stubFetch(async () => { throw new TypeError('network down'); });
    expect(await caught(chat({ message: 'x', lang: 'en-IN' }))).toMatchObject({ kind: 'offline' });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('does not call the network while the browser is offline', async () => {
    const f = stubFetch(async () => json(200, {}));
    configureApi({ isOnline: () => false });
    expect(await caught(translate('Hi', 'hi-IN'))).toMatchObject({ kind: 'offline', code: 'offline' });
    expect(f).not.toHaveBeenCalled();
    expect(getAiStatus().state).toBe('offline');
  });

  it('times out after the configured time, without retrying', async () => {
    vi.useFakeTimers();
    const f = stubFetch((_u, init) => new Promise((_r, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const p = caught(translate('Hi', 'hi-IN'));
    await vi.advanceTimersByTimeAsync(30_001);
    expect(await p).toMatchObject({ kind: 'timeout' });
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('cancellation', () => {
  it('aborting the caller signal aborts the request and rejects with kind aborted', async () => {
    let seen: AbortSignal | undefined;
    stubFetch((_u, init) => new Promise((_r, reject) => {
      seen = init.signal as AbortSignal;
      seen.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const ac = new AbortController();
    const p = caught(chat({ message: 'x', lang: 'en-IN' }, { signal: ac.signal }));
    await vi.waitFor(() => expect(seen).toBeDefined());
    ac.abort();
    const e = await p;
    expect(e.kind).toBe('aborted');
    expect(isAborted(e)).toBe(true);
    expect(seen?.aborted).toBe(true);
    expect(getAiStatus().state).toBe('unknown'); // an abort says nothing about availability
  });

  it('an already aborted signal makes no request', async () => {
    const f = stubFetch(async () => json(200, { reply: 'x' }));
    const ac = new AbortController();
    ac.abort();
    expect((await caught(chat({ message: 'x', lang: 'en-IN' }, { signal: ac.signal }))).kind).toBe('aborted');
    expect(f).not.toHaveBeenCalled();
  });

  it('an abort during the retry pause is aborted, not offline', async () => {
    const ac = new AbortController();
    const f = stubFetch(async () => { queueMicrotask(() => ac.abort()); throw new TypeError('network down'); });
    configureApi({ retryDelayMs: 50 });
    expect((await caught(translate('Hi', 'hi-IN', { signal: ac.signal }))).kind).toBe('aborted');
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('typed functions', () => {
  it('chat posts the context and returns the reply text', async () => {
    const f = stubFetch(async () => json(200, { reply: 'Hello!' }));
    const r = await chat({ message: 'Hi', lang: 'hi-IN', context: { board: 'uno', running: true, mistakes: ['LED reversed'] } });
    expect(r).toBe('Hello!');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('/api/ustaad/chat');
    expect(JSON.parse(String(init.body))).toEqual({
      message: 'Hi', lang: 'hi-IN', context: { board: 'uno', running: true, mistakes: ['LED reversed'] },
    });
    expect(getAiStatus().state).toBe('available');
  });

  it('chat treats an empty reply as a server error', async () => {
    stubFetch(async () => json(200, { reply: '  ' }));
    expect(await caught(chat({ message: 'x', lang: 'en-IN' }))).toMatchObject({ kind: 'server' });
  });

  it('tts returns the audio bytes and rejects a non-audio 200', async () => {
    stubFetch(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/wav' } }));
    expect(new Uint8Array(await tts('hello', 'en-IN'))).toEqual(new Uint8Array([1, 2, 3]));
    stubFetch(async () => json(200, { error: 'x' }));
    expect(await caught(tts('hello', 'en-IN'))).toMatchObject({ kind: 'server' });
  });

  it('stt sends a multipart form and returns the transcript', async () => {
    const f = stubFetch(async () => json(200, { transcript: 'blink the led' }));
    expect(await stt(new Blob(['x'], { type: 'audio/webm' }), 'en-IN')).toBe('blink the led');
    const body = f.mock.calls[0][1].body as FormData;
    expect(body.get('lang')).toBe('en-IN');
    expect(body.get('audio')).toBeInstanceOf(Blob);
  });

  it('scoreQuiz returns the grade', async () => {
    stubFetch(async () => json(200, { correct: true, score: 0.5, fallback: true }));
    expect(await scoreQuiz({ question: 'q', answer: 'a', expected_keywords: ['a'] })).toEqual({ correct: true, score: 0.5, fallback: true });
  });
});

describe('health and the status store', () => {
  it('health reflects ai_available in the status', async () => {
    stubFetch(async () => json(200, { ai_available: true }));
    expect(await health()).toBe(true);
    expect(getAiStatus().state).toBe('available');
    stubFetch(async () => json(200, { ai_available: false }));
    expect(await health()).toBe(false);
    expect(getAiStatus()).toEqual({ state: 'unavailable', reason: 'not_configured' });
  });

  it('ensureAiStatus checks /health once, however often it is called', async () => {
    const f = stubFetch(async () => json(200, { ai_available: true }));
    ensureAiStatus();
    ensureAiStatus();
    await recheckAiStatus();
    await vi.waitFor(() => expect(getAiStatus().state).toBe('available'));
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('browser offline and online events move the status', async () => {
    const f = stubFetch(async () => json(200, { ai_available: true }));
    ensureAiStatus();
    await vi.waitFor(() => expect(getAiStatus().state).toBe('available'));
    window.dispatchEvent(new Event('offline'));
    expect(getAiStatus().state).toBe('offline');
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(getAiStatus().state).toBe('available'));
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('unavailable stays until a re-check, and Retry (recheck) recovers it', async () => {
    stubFetch(async () => json(402, {}));
    await caught(chat({ message: 'x', lang: 'en-IN' }));
    expect(getAiStatus().state).toBe('unavailable');
    stubFetch(async () => json(200, { ai_available: true }));
    await recheckAiStatus();
    expect(getAiStatus().state).toBe('available');
  });
});
