import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createNarration,
  createSarvamProvider,
  speakable,
  type Narration,
} from '../../ustaad/services/narration';
import { configureApi, resetApiForTests } from '../../ustaad/services/api';
import { resetAiStatusForTests } from '../../ustaad/services/aiStatusStore';

// ── Fakes ────────────────────────────────────────────────────────────────────

class FakeSource {
  playbackRate = { value: 1 };
  buffer: unknown = null;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  connect() {}
  disconnect() {}
  start() { this.started = true; }
  stop() { this.stopped = true; }
  /** Simulates the audio reaching its natural end. */
  finish() { this.onended?.(); }
}
class FakeGain {
  gain = { value: 1 };
  connect() {}
  disconnect() {}
}
class FakeContext {
  state: AudioContextState = 'running';
  destination = {};
  sources: FakeSource[] = [];
  gains: FakeGain[] = [];
  decoded = 0;
  async decodeAudioData(_b: ArrayBuffer) { return { id: ++this.decoded } as unknown as AudioBuffer; }
  createGain() { const g = new FakeGain(); this.gains.push(g); return g; }
  createBufferSource() { const s = new FakeSource(); this.sources.push(s); return s; }
  async suspend() { this.state = 'suspended'; }
  async resume() { this.state = 'running'; }
  get live() { return this.sources.filter((s) => s.started && !s.stopped).length; }
}

const audio = () =>
  new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/wav' } });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

type FetchImpl = (url: string, init: RequestInit) => Promise<Response>;

function setup(impl: FetchImpl, opts: { auto?: boolean; cacheSize?: number; cooldownMs?: number } = {}) {
  const ctx = new FakeContext();
  const calls: { text: string; lang: string; signal: AbortSignal }[] = [];
  const fetchFn = vi.fn((url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    calls.push({ text: body.text, lang: body.lang, signal: init.signal as AbortSignal });
    return impl(url, init);
  });
  // The voice request goes through the shared AI client; its fetch is the injection point.
  configureApi({ fetch: fetchFn as unknown as typeof fetch, isOnline: () => true, retryDelayMs: 1 });
  let clock = 1_000_000;
  const notices: Array<() => void> = [];
  const prefs = { auto: opts.auto ?? true, speed: 1 };
  const service: Narration = createNarration({
    provider: createSarvamProvider({
      createAudioContext: () => ctx as unknown as AudioContext,
      cacheSize: opts.cacheSize,
    }),
    notifyUnavailable: (retry) => { notices.push(retry); },
    now: () => clock,
    cooldownMs: opts.cooldownMs ?? 60_000,
    prefs: {
      getAuto: () => prefs.auto,
      getSpeed: () => prefs.speed,
      setSpeed: (s) => { prefs.speed = s; },
    },
  });
  return { service, ctx, fetchFn, calls, notices, prefs, advance: (ms: number) => { clock += ms; } };
}

/** A fetch whose responses are released by hand, and which rejects when its signal aborts. */
function deferredFetch() {
  const pending: Array<{ resolve: (r: Response) => void; text: string }> = [];
  const impl: FetchImpl = (_url, init) =>
    new Promise<Response>((resolve, reject) => {
      const body = JSON.parse(init.body as string);
      pending.push({ resolve, text: body.text });
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
  return { impl, pending };
}

let current: Narration | null = null;
afterEach(() => { current?.dispose(); current = null; resetApiForTests(); resetAiStatusForTests(); });
const make = (...a: Parameters<typeof setup>) => { const s = setup(...a); current = s.service; return s; };

// ── Tests ────────────────────────────────────────────────────────────────────

describe('speakable', () => {
  it('drops code lines and bullet symbols', () => {
    expect(speakable('Blink the LED.\nvoid setup() {\n}\n• then wait')).toBe('Blink the LED. then wait');
  });
});

describe('narration service', () => {
  it('plays at most one source at a time', async () => {
    const t = make(async () => audio());
    await t.service.play('first text', 'en-IN');
    expect(t.ctx.live).toBe(1);
    await t.service.play('second text', 'en-IN');
    expect(t.ctx.sources).toHaveLength(2);
    expect(t.ctx.sources[0].stopped).toBe(true);
    expect(t.ctx.live).toBe(1);
    expect(t.service.getSnapshot().state).toBe('playing');
  });

  it('drops a late response that belongs to an older play()', async () => {
    const d = deferredFetch();
    const t = make(d.impl);
    const a = t.service.play('older text', 'en-IN', { id: 'a' });
    const b = t.service.play('newer text', 'en-IN', { id: 'b' });
    // Release the newer one first, then the older one arrives late.
    d.pending.find((p) => p.text === 'newer text')!.resolve(audio());
    await b;
    d.pending.find((p) => p.text === 'older text')!.resolve(audio());
    await a;
    expect(t.ctx.sources).toHaveLength(1);
    expect(t.ctx.live).toBe(1);
    expect(t.service.getSnapshot()).toMatchObject({ state: 'playing', currentId: 'b' });
  });

  it('aborts the in-flight request on stop() and plays nothing afterwards', async () => {
    const d = deferredFetch();
    const t = make(d.impl);
    const p = t.service.play('slow text', 'ta-IN');
    expect(t.service.getSnapshot().state).toBe('loading');
    t.service.stop();
    expect(t.calls[0].signal.aborted).toBe(true);
    await p;
    expect(t.service.getSnapshot().state).toBe('stopped');
    expect(t.ctx.sources).toHaveLength(0);
  });

  it('applies speed and mute to the playing voice; mute does not cancel or persist', async () => {
    const t = make(async () => audio());
    await t.service.play('some text', 'en-IN');
    t.service.setSpeed(1.5);
    expect(t.ctx.sources[0].playbackRate.value).toBe(1.5);
    expect(t.prefs.speed).toBe(1.5);
    t.service.setSpeed(2); // not an offered speed
    expect(t.service.getSnapshot().speed).toBe(1.5);

    t.service.setMuted(true);
    expect(t.ctx.gains[0].gain.value).toBe(0);
    expect(t.service.getSnapshot().state).toBe('playing');
    expect(t.ctx.sources[0].stopped).toBe(false);
    t.service.setMuted(false);
    expect(t.ctx.gains[0].gain.value).toBe(1);

    // New playback starts at the chosen speed and mute setting.
    t.service.setMuted(true);
    await t.service.play('other text', 'en-IN');
    expect(t.ctx.sources[1].playbackRate.value).toBe(1.5);
    expect(t.ctx.gains[1].gain.value).toBe(0);
  });

  it('pauses and resumes through the audio context', async () => {
    const t = make(async () => audio());
    await t.service.play('some text', 'en-IN');
    await t.service.pause();
    expect(t.service.getSnapshot().state).toBe('paused');
    expect(t.ctx.state).toBe('suspended');
    await t.service.resume();
    expect(t.service.getSnapshot().state).toBe('playing');
    expect(t.ctx.state).toBe('running');
  });

  it('replays from the buffer cache without a new request', async () => {
    const t = make(async () => audio());
    await t.service.play('cached text', 'en-IN', { id: 'x' });
    t.ctx.sources[0].finish();
    expect(t.service.getSnapshot().state).toBe('idle');
    await t.service.replay();
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
    expect(t.ctx.sources).toHaveLength(2);
    expect(t.ctx.decoded).toBe(1);
    expect(t.service.getSnapshot().state).toBe('playing');
  });

  it('keeps only the most recent buffers (LRU)', async () => {
    const t = make(async () => audio(), { cacheSize: 2 });
    await t.service.play('one', 'en-IN');
    await t.service.play('two', 'en-IN');
    await t.service.play('three', 'en-IN'); // evicts "one"
    await t.service.play('two', 'en-IN'); // hit
    expect(t.fetchFn).toHaveBeenCalledTimes(3);
    await t.service.play('one', 'en-IN'); // miss again
    expect(t.fetchFn).toHaveBeenCalledTimes(4);
  });

  it('automatic narration needs the saved preference', async () => {
    const t = make(async () => audio(), { auto: false });
    await t.service.play('some text', 'en-IN', { auto: true });
    expect(t.fetchFn).not.toHaveBeenCalled();
    await t.service.play('some text', 'en-IN'); // the learner pressed Listen
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
  });

  describe('circuit breaker', () => {
    const unavailable = () => json(402, { error: 'provider_unavailable', code: 'payment_required', retryable: false });

    it('makes one request and raises one notice after a 402, however many steps follow', async () => {
      const t = make(async () => unavailable());
      await t.service.play('step one', 'en-IN', { auto: true });
      expect(t.service.getSnapshot().state).toBe('unavailable');
      for (const text of ['step two', 'step three', 'step four', 'step five']) {
        await t.service.play(text, 'en-IN', { auto: true });
      }
      await t.service.play('manual click', 'en-IN'); // Listen while unavailable: shown, not requested
      expect(t.fetchFn).toHaveBeenCalledTimes(1);
      expect(t.notices).toHaveLength(1);
      expect(t.service.getSnapshot().state).toBe('unavailable');
    });

    it('treats a network failure and a non-audio 200 answer as unavailable', async () => {
      const a = make(async () => { throw new TypeError('network down'); });
      await a.service.play('some text', 'en-IN');
      expect(a.service.getSnapshot().state).toBe('unavailable');
      const b = make(async () => json(200, { error: 'x' }));
      await b.service.play('some text', 'en-IN');
      expect(b.service.getSnapshot().state).toBe('unavailable');
      expect(b.notices).toHaveLength(1);
    });

    it('Retry clears the breaker and plays the last request', async () => {
      let ok = false;
      const t = make(async () => (ok ? audio() : unavailable()));
      await t.service.play('retry me', 'en-IN', { id: 'r' });
      expect(t.service.getSnapshot().state).toBe('unavailable');
      ok = true;
      await t.notices[0](); // the notice's Retry action
      await vi.waitFor(() => expect(t.service.getSnapshot().state).toBe('playing'));
      expect(t.fetchFn).toHaveBeenCalledTimes(2);
      expect(t.service.getSnapshot().currentId).toBe('r');
    });

    it('allows a new request, and a new notice, after the cool-down', async () => {
      const t = make(async () => unavailable(), { cooldownMs: 1000 });
      await t.service.play('first', 'en-IN');
      t.advance(1001);
      await t.service.play('second', 'en-IN', { auto: true });
      expect(t.fetchFn).toHaveBeenCalledTimes(2);
      expect(t.notices).toHaveLength(2);
    });

    it('still replays cached audio while the voice is unavailable', async () => {
      let ok = true;
      const t = make(async () => (ok ? audio() : unavailable()));
      await t.service.play('known text', 'en-IN');
      t.ctx.sources[0].finish();
      ok = false;
      await t.service.play('unknown text', 'en-IN');
      expect(t.service.getSnapshot().state).toBe('unavailable');
      await t.service.play('known text', 'en-IN');
      expect(t.service.getSnapshot().state).toBe('playing');
      expect(t.fetchFn).toHaveBeenCalledTimes(2);
    });

    it('a decode failure is an error, not an outage', async () => {
      const t = make(async () => audio());
      t.ctx.decodeAudioData = async () => { throw new Error('bad audio'); };
      await t.service.play('some text', 'en-IN');
      expect(t.service.getSnapshot().state).toBe('error');
      expect(t.service.getSnapshot().unavailableUntil).toBe(0);
    });

    it('never stays loading: a hung request times out as unavailable', async () => {
      vi.useFakeTimers();
      try {
        const ctx = new FakeContext();
        configureApi({
          fetch: ((_u: string, init: RequestInit) =>
            new Promise((_r, reject) => {
              init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
            })) as unknown as typeof fetch,
          isOnline: () => true,
        });
        const service = createNarration({
          provider: createSarvamProvider({
            createAudioContext: () => ctx as unknown as AudioContext,
            timeoutMs: 5000,
          }),
          notifyUnavailable: () => {},
          prefs: { getAuto: () => true, getSpeed: () => 1, setSpeed: () => {} },
        });
        current = service;
        const p = service.play('hung request', 'en-IN');
        await vi.advanceTimersByTimeAsync(5001);
        await p;
        expect(service.getSnapshot().state).toBe('unavailable');
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
