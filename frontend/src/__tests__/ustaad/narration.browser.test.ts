import { configureApi, resetApiForTests } from '../../ustaad/services/api';
import { resetAiStatusForTests } from '../../ustaad/services/aiStatusStore';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createBrowserProvider,
  createNarration,
  createSarvamProvider,
  pickVoice,
  splitSentences,
  type Narration,
  type SpeechSynthLike,
} from '../../ustaad/services/narration';

// ── Fakes ────────────────────────────────────────────────────────────────────

interface FakeUtterance {
  text: string;
  voice: { lang: string; name: string } | null;
  lang: string;
  rate: number;
  volume: number;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}
const voice = (lang: string) => ({ lang, name: `Voice ${lang}` }) as unknown as SpeechSynthesisVoice;

class FakeSynth implements SpeechSynthLike {
  voices: SpeechSynthesisVoice[];
  spoken: FakeUtterance[] = [];
  cancels = 0;
  paused = false;
  listeners = new Set<() => void>();
  constructor(voices: string[]) { this.voices = voices.map(voice); }
  getVoices() { return this.voices; }
  speak(u: SpeechSynthesisUtterance) { this.spoken.push(u as unknown as FakeUtterance); }
  cancel() { this.cancels++; }
  pause() { this.paused = true; }
  resume() { this.paused = false; }
  addEventListener(_t: 'voiceschanged', fn: () => void) { this.listeners.add(fn); }
  removeEventListener(_t: 'voiceschanged', fn: () => void) { this.listeners.delete(fn); }
  /** The engine finished the latest utterance. */
  finishLast() { this.spoken[this.spoken.length - 1].onend?.(); }
  get last() { return this.spoken[this.spoken.length - 1]; }
}
const utterance = (text: string): SpeechSynthesisUtterance =>
  ({ text, voice: null, lang: '', rate: 1, volume: 1, onend: null, onerror: null }) as unknown as SpeechSynthesisUtterance;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function setup(voices: string[], sarvamFetch?: () => Promise<Response>) {
  const synth = new FakeSynth(voices);
  const fetchFn = vi.fn(sarvamFetch ?? (async () => json(402, { error: 'provider_unavailable', code: 'insufficient_credits', retryable: false })));
  configureApi({ fetch: fetchFn as unknown as typeof fetch, isOnline: () => true, retryDelayMs: 1 });
  const notices: Array<() => void> = [];
  const prefs = { auto: true, speed: 1, provider: 'auto' as 'auto' | 'sarvam' | 'browser' };
  const service: Narration = createNarration({
    provider: createSarvamProvider({
      createAudioContext: () => ({ state: 'running' }) as unknown as AudioContext, // never decodes: the fetch fails first
    }),
    browserProvider: createBrowserProvider({ getSynth: () => synth, createUtterance: utterance, voicesTimeoutMs: 20 }),
    notifyUnavailable: (retry) => { notices.push(retry); },
    prefs: {
      getAuto: () => prefs.auto,
      getSpeed: () => prefs.speed,
      setSpeed: (s) => { prefs.speed = s; },
      getProvider: () => prefs.provider,
      setProvider: (p) => { prefs.provider = p; },
    },
  });
  current = service;
  return { service, synth, fetchFn, notices, prefs };
}
let current: Narration | null = null;
afterEach(() => { current?.dispose(); current = null; resetApiForTests(); resetAiStatusForTests(); });

// ── Pure helpers ─────────────────────────────────────────────────────────────

describe('pickVoice', () => {
  const v = (...l: string[]) => l.map((lang) => ({ lang }));
  it('prefers en-IN, then en-GB, then en-US, then any English', () => {
    expect(pickVoice(v('en-US', 'en-GB', 'en-IN'), 'en-IN')?.lang).toBe('en-IN');
    expect(pickVoice(v('en-US', 'en-GB'), 'en-IN')?.lang).toBe('en-GB');
    expect(pickVoice(v('de-DE', 'en-US'), 'en-IN')?.lang).toBe('en-US');
    expect(pickVoice(v('de-DE', 'en-AU'), 'en-IN')?.lang).toBe('en-AU');
  });
  it('matches Hindi and Tamil by language prefix, and tolerates underscores', () => {
    expect(pickVoice(v('en-US', 'hi_IN'), 'hi-IN')?.lang).toBe('hi_IN');
    expect(pickVoice(v('ta-LK'), 'ta-IN')?.lang).toBe('ta-LK');
  });
  it('returns null when no voice fits (English never stands in for Tamil)', () => {
    expect(pickVoice(v('en-US', 'hi-IN'), 'ta-IN')).toBeNull();
    expect(pickVoice([], 'en-IN')).toBeNull();
  });
});

describe('splitSentences', () => {
  it('splits on sentence ends, including the Devanagari danda', () => {
    expect(splitSentences('One. Two! Three? चार। पाँच')).toEqual(['One.', 'Two!', 'Three?', 'चार।', 'पाँच']);
  });
  it('keeps every piece within the limit without losing words', () => {
    const long = Array.from({ length: 80 }, (_, i) => `word${i}`).join(' ');
    const parts = splitSentences(long, 60);
    expect(parts.every((p) => p.length <= 60)).toBe(true);
    expect(parts.join(' ')).toBe(long);
  });
});

// ── Browser provider through the service ─────────────────────────────────────

describe('browser voice', () => {
  it('speaks sentence by sentence with a matching voice, and labels the provider', async () => {
    const t = setup(['en-GB', 'ta-IN']);
    await t.service.playBrowser('First sentence. Second sentence.', 'en-IN', { id: 'a' });
    expect(t.service.getSnapshot()).toMatchObject({ state: 'playing', provider: 'browser', currentId: 'a' });
    expect(t.synth.spoken).toHaveLength(1);
    expect(t.synth.last.text).toBe('First sentence.');
    expect(t.synth.last.voice?.lang).toBe('en-GB');
    t.synth.finishLast();
    expect(t.synth.last.text).toBe('Second sentence.');
    t.synth.finishLast();
    expect(t.service.getSnapshot().state).toBe('idle');
    expect(t.fetchFn).not.toHaveBeenCalled();
  });

  it('picks a Tamil voice for Tamil narration', async () => {
    const t = setup(['en-US', 'ta-IN']);
    await t.service.playBrowser('வணக்கம்.', 'ta-IN');
    expect(t.synth.last.voice?.lang).toBe('ta-IN');
  });

  it('reports "noVoice" when no voice matches, without a notice or an outage', async () => {
    const t = setup(['en-US']);
    await t.service.playBrowser('வணக்கம்.', 'ta-IN');
    expect(t.service.getSnapshot()).toMatchObject({ state: 'noVoice', unavailableUntil: 0 });
    expect(t.synth.spoken).toHaveLength(0);
    expect(t.notices).toHaveLength(0);
  });

  it('waits for voiceschanged when the list is empty at first', async () => {
    const t = setup([]);
    const p = t.service.playBrowser('Hello there.', 'en-IN');
    t.synth.voices = [voice('en-US')];
    t.synth.listeners.forEach((l) => l());
    await p;
    expect(t.service.getSnapshot().state).toBe('playing');
    expect(t.synth.last.voice?.lang).toBe('en-US');
  });

  it('gives up after the timeout when no voices ever load (no endless loading)', async () => {
    const t = setup([]);
    await t.service.playBrowser('Hello there.', 'en-IN');
    expect(t.service.getSnapshot().state).toBe('noVoice');
  });

  it('cancels on stop()', async () => {
    const t = setup(['en-IN']);
    await t.service.playBrowser('One. Two.', 'en-IN');
    const before = t.synth.cancels;
    t.service.stop();
    expect(t.synth.cancels).toBe(before + 1);
    expect(t.service.getSnapshot().state).toBe('stopped');
    // A late end event of the cancelled utterance must not continue the text.
    const n = t.synth.spoken.length;
    t.synth.spoken[0].onend?.();
    expect(t.synth.spoken).toHaveLength(n);
  });

  it('a new play cancels the running browser voice, so voices never overlap', async () => {
    const t = setup(['en-IN']);
    await t.service.playBrowser('Old text. More old text.', 'en-IN', { id: 'old' });
    const before = t.synth.cancels;
    await t.service.playBrowser('New text.', 'en-IN', { id: 'new' });
    expect(t.synth.cancels).toBeGreaterThan(before);
    expect(t.synth.last.text).toBe('New text.');
    t.synth.spoken[0].onend?.(); // stale end event of the old text
    expect(t.synth.last.text).toBe('New text.');
  });

  it('applies speed as utterance rate and mute as volume 0', async () => {
    const t = setup(['en-IN']);
    await t.service.playBrowser('One. Two. Three.', 'en-IN');
    expect(t.synth.last.rate).toBe(1);
    t.service.setSpeed(1.5);
    expect(t.synth.last.rate).toBe(1.5);
    t.service.setMuted(true);
    expect(t.synth.last.volume).toBe(0);
    t.service.setMuted(false);
    expect(t.synth.last.volume).toBe(1);
    t.synth.finishLast();
    expect(t.synth.last.rate).toBe(1.5);
  });

  it('pauses and resumes through speechSynthesis', async () => {
    const t = setup(['en-IN']);
    await t.service.playBrowser('Hello there.', 'en-IN');
    await t.service.pause();
    expect(t.synth.paused).toBe(true);
    expect(t.service.getSnapshot().state).toBe('paused');
    await t.service.resume();
    expect(t.synth.paused).toBe(false);
    expect(t.service.getSnapshot().state).toBe('playing');
  });

  it('does not read code lines aloud', async () => {
    const t = setup(['en-IN']);
    await t.service.playBrowser('Blink the LED.\nvoid setup() {\n}', 'en-IN');
    expect(t.synth.last.text).toBe('Blink the LED.');
    expect(t.synth.spoken).toHaveLength(1);
  });
});

describe('Sarvam outage and the browser fallback', () => {
  it('never switches to the browser voice by itself', async () => {
    const t = setup(['en-IN']);
    await t.service.play('Some step text.', 'en-IN', { auto: true });
    expect(t.service.getSnapshot()).toMatchObject({ state: 'unavailable', provider: 'sarvam' });
    expect(t.synth.spoken).toHaveLength(0);
  });

  it('browser playback while the breaker is open makes no Sarvam request, then returns to unavailable', async () => {
    const t = setup(['en-IN']);
    await t.service.play('Some step text.', 'en-IN');
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
    await t.service.playBrowser('Some step text.', 'en-IN');
    expect(t.service.getSnapshot()).toMatchObject({ state: 'playing', provider: 'browser' });
    t.synth.finishLast();
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
    expect(t.service.getSnapshot().state).toBe('unavailable');
    expect(t.notices).toHaveLength(1);
  });

  it('the saved "browser" choice uses it directly and never contacts Sarvam; "auto" does not', async () => {
    const t = setup(['en-IN']);
    t.service.setProvider('browser');
    expect(t.prefs.provider).toBe('browser');
    await t.service.play('Hello there.', 'en-IN');
    expect(t.service.getSnapshot()).toMatchObject({ state: 'playing', provider: 'browser', providerPref: 'browser' });
    expect(t.fetchFn).not.toHaveBeenCalled();
    t.service.setProvider('auto');
    await t.service.play('Hello again.', 'en-IN');
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
  });

  it('Retry goes back to Sarvam, and a failure there still does not claim it works', async () => {
    const t = setup(['en-IN']);
    await t.service.play('Some step text.', 'en-IN');
    await t.service.retry();
    expect(t.fetchFn).toHaveBeenCalledTimes(2);
    expect(t.service.getSnapshot()).toMatchObject({ state: 'unavailable', provider: 'sarvam' });
  });
});
