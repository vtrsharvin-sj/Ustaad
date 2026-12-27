// Narration service (task 11.6): one voice at a time, under the learner's control.
//
//  - The service owns the state machine, the stale-response token, abort, the circuit breaker, the
//    notice and the preferences. A NarrationProvider owns "how a text becomes sound".
//  - Providers: `sarvam` (Bulbul through /api/ustaad/tts, played with Web Audio) and `browser`
//    (window.speechSynthesis, task 11.15), through the same interface. The browser voice is only used when
//    the learner chooses it (button or the `browser` preference); it is never switched to silently.
//  - Mute never cancels playback and is not a saved preference. Speed is saved in prefs.narration.speed.
import { loadPrefs, subscribePrefs, updatePrefs, type NarrationProviderPref } from './storage/prefs';
import { notifications } from './notifications';
import { isAborted, isAiError, tts as apiTts } from './api';

export type NarrationLang = 'en-IN' | 'hi-IN' | 'ta-IN';
/** 
oVoice: the browser has no installed voice for the language. The text stays on screen. */
export type NarrationState = 'idle' | 'loading' | 'playing' | 'paused' | 'stopped' | 'unavailable' | 'noVoice' | 'error';
export type NarrationProviderId = 'sarvam' | 'browser';

export const SPEEDS = [0.75, 1, 1.25, 1.5] as const;
export const COOLDOWN_MS = 60_000;
export const CACHE_SIZE = 20;
export const REQUEST_TIMEOUT_MS = 30_000;

/** Text that sounds sensible when spoken: drops code-looking lines and bullet symbols. */
export function speakable(text: string): string {
  return text
    .split('\n')
    .filter((l) => !/[{};]|^\s*(#|\/\/|void |int |const |float |bool )/.test(l))
    .join(' ')
    .replace(/[•→←↑↓▶✓]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

// ── Provider interface ───────────────────────────────────────────────────────

export interface PlaybackHandle {
  pause(): void | Promise<void>;
  resume(): void | Promise<void>;
  stop(): void;
  setSpeed(rate: number): void;
  setMuted(muted: boolean): void;
}
export interface PlaybackHooks {
  /** Playback reached its natural end. */
  onEnded(): void;
}
export interface NarrationRequest {
  text: string;
  lang: NarrationLang;
  speed: number;
  muted: boolean;
  signal: AbortSignal;
}
/** Thrown by a provider when the voice service cannot be used right now (402, 429, 5xx, network, timeout). */
export class ProviderUnavailableError extends Error {
  reason: string;
  status?: number;
  retryable?: boolean;
  constructor(reason: string, status?: number, retryable?: boolean) {
    super(`voice unavailable: ${reason}`);
    this.name = 'ProviderUnavailableError';
    this.reason = reason;
    this.status = status;
    this.retryable = retryable;
  }
}
export interface NarrationProvider {
  id: NarrationProviderId;
  /** Resolves once playback has started. Must not start playback when `req.signal` is already aborted. */
  start(req: NarrationRequest, hooks: PlaybackHooks): Promise<PlaybackHandle>;
  /** True when `start` would need no network request (so the circuit breaker does not apply). */
  isCached?(text: string, lang: NarrationLang): boolean;
  /** False when the platform cannot provide this voice at all (for example no speechSynthesis). */
  isSupported?(): boolean;
}

/** Thrown by the browser provider when no installed voice matches the language. */
export class NoVoiceError extends Error {
  lang: NarrationLang;
  constructor(lang: NarrationLang) {
    super(`no browser voice for ${lang}`);
    this.lang = lang;
    this.name = 'NoVoiceError';
  }
}

function abortError(): Error {
  const e = new Error('aborted');
  e.name = 'AbortError';
  return e;
}
const isAbort = (e: unknown) => e instanceof Error && e.name === 'AbortError';

// ── Sarvam provider (Bulbul via the backend, Web Audio playback) ─────────────

export interface SarvamProviderDeps {
  /** Replaces the AI client's speech call (tests); defaults to api.tts. */
  tts?: typeof apiTts;
  createAudioContext: () => AudioContext;
  cacheSize?: number;
  timeoutMs?: number;
}

export function createSarvamProvider(deps: SarvamProviderDeps): NarrationProvider {
  const cacheSize = deps.cacheSize ?? CACHE_SIZE;
  const timeoutMs = deps.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const tts = deps.tts ?? apiTts;
  // Decoded buffers (an ArrayBuffer cannot be decoded twice), least recently used first.
  const cache = new Map<string, AudioBuffer>();
  let ctx: AudioContext | null = null;
  const keyOf = (text: string, lang: string) => `${lang}|${text}`;
  const getCtx = () => {
    if (!ctx || ctx.state === 'closed') ctx = deps.createAudioContext();
    return ctx;
  };

  /** Speech bytes through the shared AI client (30 s timeout, one network retry, status reporting). */
  async function fetchAudio(req: NarrationRequest): Promise<ArrayBuffer> {
    try {
      return await tts(req.text, req.lang, { signal: req.signal, timeoutMs });
    } catch (e) {
      if (req.signal.aborted || isAborted(e)) throw abortError();
      if (isAiError(e)) throw new ProviderUnavailableError(e.code ?? e.kind, e.status, e.retryable);
      throw new ProviderUnavailableError('network');
    }
  }
  return {
    id: 'sarvam',
    isCached: (text, lang) => cache.has(keyOf(text, lang)),
    async start(req, hooks) {
      const key = keyOf(req.text, req.lang);
      const audio = getCtx();
      let buffer = cache.get(key);
      if (buffer) {
        cache.delete(key); // re-inserted below as most recently used
      } else {
        const bytes = await fetchAudio(req);
        buffer = await audio.decodeAudioData(bytes); // a decode failure is a plain Error: state "error"
      }
      cache.set(key, buffer);
      while (cache.size > cacheSize) cache.delete(cache.keys().next().value as string);
      if (req.signal.aborted) throw abortError();
      if (audio.state === 'suspended') await audio.resume();
      if (req.signal.aborted) throw abortError();

      const gain = audio.createGain();
      gain.gain.value = req.muted ? 0 : 1;
      gain.connect(audio.destination);
      const src = audio.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = req.speed;
      src.connect(gain);
      let live = true;
      src.onended = () => {
        if (!live) return;
        live = false;
        hooks.onEnded();
      };
      src.start();
      return {
        pause: () => audio.suspend(),
        resume: () => audio.resume(),
        stop: () => {
          live = false;
          src.onended = null;
          try { src.stop(); } catch { /* already stopped */ }
          try { src.disconnect(); gain.disconnect(); } catch { /* already disconnected */ }
          // A paused context would hold the next narration; wake it.
          if (audio.state === 'suspended') void audio.resume();
        },
        setSpeed: (rate) => { src.playbackRate.value = rate; },
        setMuted: (m) => { gain.gain.value = m ? 0 : 1; },
      };
    },
  };
}

// ── Browser provider (window.speechSynthesis) ────────────────────────────────

/** The part of SpeechSynthesis that the provider uses (a fake implements it in tests). */
export interface SpeechSynthLike {
  getVoices(): SpeechSynthesisVoice[];
  speak(u: SpeechSynthesisUtterance): void;
  cancel(): void;
  pause(): void;
  resume(): void;
  addEventListener?(type: 'voiceschanged', fn: () => void): void;
  removeEventListener?(type: 'voiceschanged', fn: () => void): void;
}
export interface BrowserProviderDeps {
  getSynth: () => SpeechSynthLike | null;
  createUtterance: (text: string) => SpeechSynthesisUtterance;
  /** How long to wait for `voiceschanged` when the voice list is still empty. */
  voicesTimeoutMs?: number;
}
export const VOICES_TIMEOUT_MS = 1500;
/** Chrome stops an utterance after about 15 seconds, so each one stays short. */
export const MAX_CHUNK_CHARS = 160;

/** Voice language tags to accept, best first. */
const VOICE_PREFERENCE: Record<NarrationLang, string[]> = {
  'en-IN': ['en-in', 'en-gb', 'en-us', 'en'],
  'hi-IN': ['hi'],
  'ta-IN': ['ta'],
};

/** The installed voice that fits `lang` best, or null. en-IN falls back to en-GB, then en-US, then any English. */
export function pickVoice<V extends { lang: string }>(voices: readonly V[], lang: NarrationLang): V | null {
  const norm = (v: V) => v.lang.toLowerCase().replace(/_/g, '-');
  for (const want of VOICE_PREFERENCE[lang]) {
    const exact = voices.find((v) => norm(v) === want);
    if (exact) return exact;
    if (want.length === 2) {
      const prefix = voices.find((v) => norm(v).startsWith(want + '-') || norm(v) === want);
      if (prefix) return prefix;
    }
  }
  return null;
}

/** Splits text into short, sentence-sized pieces. */
export function splitSentences(text: string, max = MAX_CHUNK_CHARS): string[] {
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?।॥])\s+/)) {
    let rest = sentence.trim();
    while (rest.length > max) {
      // Prefer a comma or a space near the limit.
      let cut = Math.max(rest.lastIndexOf(',', max), rest.lastIndexOf(' ', max));
      if (cut < max / 2) cut = max;
      out.push(rest.slice(0, cut + (rest[cut] === ',' ? 1 : 0)).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

export function createBrowserProvider(deps: BrowserProviderDeps): NarrationProvider {
  const timeoutMs = deps.voicesTimeoutMs ?? VOICES_TIMEOUT_MS;

  function loadVoices(synth: SpeechSynthLike, signal: AbortSignal): Promise<SpeechSynthesisVoice[]> {
    const now = synth.getVoices();
    if (now.length > 0) return Promise.resolve(now);
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        synth.removeEventListener?.('voiceschanged', finish);
        signal.removeEventListener('abort', finish);
        resolve(synth.getVoices());
      };
      const timer = setTimeout(finish, timeoutMs);
      synth.addEventListener?.('voiceschanged', finish);
      signal.addEventListener('abort', finish);
    });
  }

  return {
    id: 'browser',
    isSupported: () => deps.getSynth() !== null,
    async start(req, hooks) {
      const synth = deps.getSynth();
      if (!synth) throw new NoVoiceError(req.lang);
      const voices = await loadVoices(synth, req.signal);
      if (req.signal.aborted) throw abortError();
      const voice = pickVoice(voices, req.lang);
      if (!voice) throw new NoVoiceError(req.lang);
      const chunks = splitSentences(req.text);
      if (chunks.length === 0) throw abortError();

      let index = 0;
      let gen = 0; // bumped on every cancel, so callbacks of a cancelled utterance are ignored
      let stopped = false;
      let paused = false;
      let speed = req.speed;
      let muted = req.muted;

      const speakNext = () => {
        if (stopped) return;
        if (index >= chunks.length) {
          stopped = true;
          hooks.onEnded();
          return;
        }
        const mine = ++gen;
        const u = deps.createUtterance(chunks[index++]);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = speed;
        u.volume = muted ? 0 : 1;
        u.onend = () => { if (mine === gen) speakNext(); };
        u.onerror = () => {
          if (mine !== gen || stopped) return;
          stopped = true; // the engine gave up: end instead of hanging
          hooks.onEnded();
        };
        synth.speak(u);
      };
      // The current sentence is spoken again with the new rate or volume (a running utterance cannot change).
      const restartCurrent = () => {
        if (stopped || paused || index === 0) return;
        gen++;
        index--;
        synth.cancel();
        speakNext();
      };

      synth.cancel(); // never overlap another narration
      speakNext();
      return {
        pause: () => { paused = true; synth.pause(); },
        resume: () => { paused = false; synth.resume(); },
        stop: () => {
          stopped = true;
          gen++;
          synth.cancel();
        },
        setSpeed: (rate) => { speed = rate; restartCurrent(); },
        setMuted: (m) => { muted = m; restartCurrent(); },
      };
    },
  };
}

// ── The service ──────────────────────────────────────────────────────────────

export interface NarrationSnapshot {
  state: NarrationState;
  /** The id given to the latest play(); lets a button know whether the voice is reading its text. */
  currentId: string | null;
  /** The voice that is (or was last) used for playback. Only reads playing after real audio started. */
  provider: NarrationProviderId;
  /** The saved choice: uto is Sarvam first, with the browser voice offered when Sarvam is unavailable. */
  providerPref: NarrationProviderPref;
  /** True when the browser can speak at all (speechSynthesis exists). */
  browserAvailable: boolean;
  speed: number;
  muted: boolean;
  /** Epoch ms until which the voice is treated as unavailable (0 when not). */
  unavailableUntil: number;
  /** True when a replay is possible (something was played before). */
  canReplay: boolean;
}

export interface PlayOptions {
  /** Identifies the text for the UI. Defaults to the language and text. */
  id?: string;
  /** Automatic narration: needs prefs.narration.auto, and is silently skipped while the voice is unavailable. */
  auto?: boolean;
  /** Use this voice for this playback only (the learner pressed a specific button). */
  provider?: NarrationProviderId;
}

export interface NarrationDeps {
  /** The Sarvam voice. */
  provider: NarrationProvider;
  browserProvider: NarrationProvider;
  /** Shows the single "voice unavailable" notice with a Retry action. */
  notifyUnavailable: (retry: () => void) => void;
  now: () => number;
  cooldownMs: number;
  prefs: {
    getAuto: () => boolean;
    getSpeed: () => number;
    setSpeed: (speed: number) => void;
    getProvider?: () => NarrationProviderPref;
    setProvider?: (p: NarrationProviderPref) => void;
    subscribe?: (fn: () => void) => () => void;
  };
}

export function createNarration(overrides: Partial<NarrationDeps> = {}) {
  const deps: NarrationDeps = {
    provider:
      overrides.provider ??
      createSarvamProvider({
        createAudioContext: () => new AudioContext(),
      }),
    browserProvider:
      overrides.browserProvider ??
      createBrowserProvider({
        getSynth: () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null),
        createUtterance: (text) => new SpeechSynthesisUtterance(text),
      }),
    notifyUnavailable: overrides.notifyUnavailable ?? ((retry) => { notifications.voiceUnavailable(retry); }),
    now: overrides.now ?? (() => Date.now()),
    cooldownMs: overrides.cooldownMs ?? COOLDOWN_MS,
    prefs: overrides.prefs ?? {
      getAuto: () => loadPrefs().narration.auto,
      getSpeed: () => loadPrefs().narration.speed,
      setSpeed: (speed) => {
        const p = loadPrefs();
        updatePrefs({ narration: { ...p.narration, speed } });
      },
      getProvider: () => loadPrefs().narration.provider,
      setProvider: (provider) => {
        const p = loadPrefs();
        updatePrefs({ narration: { ...p.narration, provider } });
      },
      subscribe: subscribePrefs,
    },
  };

  const listeners = new Set<() => void>();
  let snap: NarrationSnapshot = {
    state: 'idle',
    currentId: null,
    provider: deps.provider.id,
    providerPref: deps.prefs.getProvider?.() ?? 'auto',
    browserAvailable: deps.browserProvider.isSupported?.() ?? true,
    speed: deps.prefs.getSpeed(),
    muted: false,
    unavailableUntil: 0,
    canReplay: false,
  };
  const set = (patch: Partial<NarrationSnapshot>) => {
    snap = { ...snap, ...patch };
    listeners.forEach((l) => l());
  };

  let token = 0;
  let controller: AbortController | null = null;
  let handle: PlaybackHandle | null = null;
  let last: { text: string; lang: NarrationLang; id: string; provider?: NarrationProviderId } | null = null;
  let noticeUntil = 0; // one notice per cool-down window
  let breakerTimer: ReturnType<typeof setTimeout> | null = null;

  const breakerOpen = () => snap.unavailableUntil > deps.now();

  function abortCurrent(): void {
    token++;
    controller?.abort();
    controller = null;
    handle?.stop();
    handle = null;
  }

  function raiseNotice(): void {
    if (deps.now() < noticeUntil) return;
    noticeUntil = deps.now() + deps.cooldownMs;
    deps.notifyUnavailable(() => { void api.retry(); });
  }

  function openBreaker(): void {
    const until = deps.now() + deps.cooldownMs;
    set({ state: 'unavailable', unavailableUntil: until });
    if (breakerTimer) clearTimeout(breakerTimer);
    breakerTimer = setTimeout(() => {
      breakerTimer = null;
      if (snap.state === 'unavailable' && !breakerOpen()) set({ state: 'idle', unavailableUntil: 0 });
    }, deps.cooldownMs);
    raiseNotice();
  }

  function closeBreaker(): void {
    if (breakerTimer) clearTimeout(breakerTimer);
    breakerTimer = null;
    noticeUntil = 0;
    if (snap.unavailableUntil !== 0 || snap.state === 'unavailable') set({ unavailableUntil: 0, state: 'idle' });
  }

  const api = {
    getSnapshot: (): NarrationSnapshot => snap,
    subscribe(fn: () => void): () => void {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },

    async play(text: string, lang: NarrationLang, opts: PlayOptions = {}): Promise<void> {
      const spoken = speakable(text);
      if (!spoken) return;
      if (opts.auto && !deps.prefs.getAuto()) return;
      const id = opts.id ?? `${lang}|${spoken}`;
      // The browser voice is used only when asked for (button or saved choice), never as a silent fallback.
      const wanted: NarrationProviderId =
        opts.provider ?? (deps.prefs.getProvider?.() === 'browser' ? 'browser' : 'sarvam');
      const provider = wanted === 'browser' ? deps.browserProvider : deps.provider;
      last = { text, lang, id, provider: opts.provider };

      if (provider.id === 'sarvam' && !provider.isCached?.(spoken, lang) && breakerOpen()) {
        // Automatic narration stays quiet. A learner's own click leaves the unavailable state in view,
        // where Retry is offered. Neither makes a request.
        if (opts.auto) return;
        abortCurrent();
        set({ state: 'unavailable', currentId: id, canReplay: true });
        return;
      }

      abortCurrent();
      const mine = ++token;
      const ac = new AbortController();
      controller = ac;
      set({ state: 'loading', currentId: id, canReplay: true, provider: provider.id });
      try {
        const h = await provider.start(
          { text: spoken, lang, speed: snap.speed, muted: snap.muted, signal: ac.signal },
          {
            onEnded: () => {
              if (token === mine) {
                handle = null;
                // While Sarvam is still unavailable, the unavailable state (with its options) comes back.
                set({ state: breakerOpen() ? 'unavailable' : 'idle' });
              }
            },
          },
        );
        if (token !== mine) { h.stop(); return; } // a newer play() or stop() superseded this one
        handle = h;
        set({ state: 'playing' });
      } catch (e) {
        if (token !== mine || isAbort(e)) return;
        if (e instanceof NoVoiceError) {
          set({ state: 'noVoice' }); // no breaker, no notice: the control says so next to the text
        } else if (e instanceof ProviderUnavailableError) {
          openBreaker();
        } else {
          set({ state: 'error' });
          raiseNotice();
        }
      }
    },

    async pause(): Promise<void> {
      if (snap.state !== 'playing' || !handle) return;
      const h = handle;
      set({ state: 'paused' });
      await h.pause();
    },

    async resume(): Promise<void> {
      if (snap.state !== 'paused' || !handle) return;
      const h = handle;
      set({ state: 'playing' });
      await h.resume();
    },

    stop(): void {
      abortCurrent();
      if (snap.state === 'loading' || snap.state === 'playing' || snap.state === 'paused') set({ state: 'stopped' });
    },

    replay(): Promise<void> {
      return last ? api.play(last.text, last.lang, { id: last.id, provider: last.provider }) : Promise.resolve();
    },

    /** Reads the text with the browser voice (a deliberate choice; Sarvam is not contacted). */
    playBrowser(text: string, lang: NarrationLang, opts: { id?: string } = {}): Promise<void> {
      return api.play(text, lang, { id: opts.id, provider: 'browser' });
    },

    /** Saves the voice choice. `auto` and `sarvam` use Sarvam; `browser` uses the browser voice. */
    setProvider(pref: NarrationProviderPref): void {
      deps.prefs.setProvider?.(pref);
      set({ providerPref: pref });
    },

    /** Clears the circuit breaker and tries again with `req` (or the latest request). */
    async retry(req?: { text: string; lang: NarrationLang; id?: string }): Promise<void> {
      closeBreaker();
      const r = req ? { text: req.text, lang: req.lang, id: req.id } : last;
      if (r) await api.play(r.text, r.lang, { id: r.id });
    },

    /** Silences output without cancelling playback. Not a saved preference. */
    setMuted(muted: boolean): void {
      handle?.setMuted(muted);
      set({ muted });
    },

    setSpeed(speed: number): void {
      if (!(SPEEDS as readonly number[]).includes(speed)) return;
      deps.prefs.setSpeed(speed);
      handle?.setSpeed(speed);
      set({ speed });
    },

    /** For tests and teardown. */
    dispose(): void {
      abortCurrent();
      if (breakerTimer) clearTimeout(breakerTimer);
      unsubscribePrefs?.();
      listeners.clear();
    },
  };

  // A speed changed elsewhere (Settings, another tab) applies to the playing voice too.
  const unsubscribePrefs = deps.prefs.subscribe?.(() => {
    const speed = deps.prefs.getSpeed();
    if (speed !== snap.speed) {
      handle?.setSpeed(speed);
      set({ speed });
    }
    const pref = deps.prefs.getProvider?.();
    if (pref && pref !== snap.providerPref) set({ providerPref: pref });
  });

  return api;
}

export type Narration = ReturnType<typeof createNarration>;

/** The app-wide narration controller. */
export const narration: Narration = createNarration();
