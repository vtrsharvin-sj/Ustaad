// Voice recorder for the tutor: a small state machine around MediaRecorder.
//
//   idle -> requesting -> recording -> transcribing -> idle
//                \            \             \
//                 +------------+-------------+--> error(kind)      (cancel returns to idle from any state)
//
// The browser APIs are injected (`RecorderDeps`), so the whole flow runs in tests with fakes. `reduce` is the pure
// transition function; `createRecorder` is the thin imperative shell that talks to the devices and the timers.
//
// Rules:
//  - a recording auto-stops (and is sent) at MAX_RECORDING_MS; one shorter than MIN_RECORDING_MS is not sent
//  - cancel discards the audio: no speech-to-text request is made, and one in flight is aborted
//  - every microphone track is stopped on stop, cancel, error and dispose, so the browser's recording
//    indicator always goes away
//  - after a "speech-to-text unavailable" error the recorder refuses to start again until `dismiss()`, so a dead
//    provider is never hit by repeated automatic requests
import { isAborted, isAiError } from './api';

export const MAX_RECORDING_MS = 60_000;
export const MIN_RECORDING_MS = 500;
const TICK_MS = 100;

export type RecorderErrorKind = 'denied' | 'noDevice' | 'tooShort' | 'unavailable' | 'failed' | 'noSpeech';

export type RecorderState =
  | { kind: 'idle' }
  | { kind: 'requesting' }
  | { kind: 'recording'; elapsedMs: number; level: number }
  | { kind: 'transcribing' }
  | { kind: 'error'; error: RecorderErrorKind };

export type RecorderEvent =
  | { type: 'request' }
  | { type: 'granted' }
  | { type: 'tick'; elapsedMs: number; level: number }
  | { type: 'stopped' }
  | { type: 'done' }
  | { type: 'fail'; error: RecorderErrorKind }
  | { type: 'cancel' }
  | { type: 'dismiss' };

export const IDLE: RecorderState = { kind: 'idle' };

/** Pure transitions. Events that make no sense in the current state are ignored. */
export function reduce(s: RecorderState, e: RecorderEvent): RecorderState {
  switch (e.type) {
    case 'request':
      // A dead provider is not retried automatically: the error must be dismissed first.
      if (s.kind === 'idle' || (s.kind === 'error' && s.error !== 'unavailable')) return { kind: 'requesting' };
      return s;
    case 'granted':
      return s.kind === 'requesting' ? { kind: 'recording', elapsedMs: 0, level: 0 } : s;
    case 'tick':
      return s.kind === 'recording' ? { kind: 'recording', elapsedMs: e.elapsedMs, level: e.level } : s;
    case 'stopped':
      return s.kind === 'recording' ? { kind: 'transcribing' } : s;
    case 'done':
      return s.kind === 'transcribing' ? IDLE : s;
    case 'fail':
      return s.kind === 'idle' ? s : { kind: 'error', error: e.error };
    case 'cancel':
      return IDLE;
    case 'dismiss':
      return s.kind === 'error' ? IDLE : s;
  }
}

/** First container the browser can record (Chrome/Firefox: webm or ogg; Safari: mp4). '' lets the browser choose. */
export const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/mp4'] as const;
export function pickMimeType(isSupported: ((t: string) => boolean) | undefined): string {
  if (!isSupported) return '';
  for (const m of MIME_CANDIDATES) {
    try {
      if (isSupported(m)) return m;
    } catch { /* an odd implementation: try the next one */ }
  }
  return '';
}

/** Maps a getUserMedia rejection to an error kind. */
export function classifyMediaError(e: unknown): RecorderErrorKind {
  const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'noDevice';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotReadableError' || name === 'AbortError') return 'failed';
  return 'denied';
}

// ── Injectable browser pieces ─────────────────────────────────────────────────

export interface RecorderTrack { stop(): void }
export interface RecorderStream { getTracks(): RecorderTrack[] }
export interface RecorderMedia {
  state: 'inactive' | 'recording' | 'paused';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  onerror: (() => void) | null;
  start(timesliceMs?: number): void;
  stop(): void;
}
export interface LevelMeter { read(): number; close(): void }

export interface RecorderDeps {
  getUserMedia: (c: { audio: true }) => Promise<RecorderStream>;
  createRecorder: (stream: RecorderStream, mimeType: string) => RecorderMedia;
  isTypeSupported?: (t: string) => boolean;
  /** Optional input-level meter (0..1). */
  createLevelMeter?: (stream: RecorderStream) => LevelMeter | null;
  now?: () => number;
  setInterval?: (fn: () => void, ms: number) => unknown;
  clearInterval?: (id: unknown) => void;
}

/** The real browser implementations. Returns null deps pieces where the browser lacks the API. */
export function browserDeps(): RecorderDeps | null {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return null;
  return {
    getUserMedia: (c) => navigator.mediaDevices.getUserMedia(c),
    createRecorder: (stream, mimeType) =>
      new MediaRecorder(stream as MediaStream, mimeType ? { mimeType } : {}) as unknown as RecorderMedia,
    isTypeSupported: (t) => MediaRecorder.isTypeSupported(t),
    createLevelMeter: (stream) => {
      try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return null;
        const ctx = new Ctx();
        const src = ctx.createMediaStreamSource(stream as MediaStream);
        const an = ctx.createAnalyser();
        an.fftSize = 256;
        src.connect(an);
        const buf = new Uint8Array(an.fftSize);
        return {
          read() {
            an.getByteTimeDomainData(buf);
            let peak = 0;
            for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
            return Math.min(1, peak / 64);
          },
          close() { void ctx.close().catch(() => undefined); },
        };
      } catch {
        return null;
      }
    },
  };
}

export interface RecorderOptions {
  /** Turns the recording into text. Receives an AbortSignal that cancel() triggers. */
  transcribe: (audio: Blob, signal: AbortSignal) => Promise<string>;
  /** Called with a non-empty transcript. Never called after cancel(). */
  onTranscript: (text: string) => void;
  maxMs?: number;
  minMs?: number;
}

export interface Recorder {
  getState(): RecorderState;
  subscribe(fn: () => void): () => void;
  start(): Promise<void>;
  /** Stop recording and send the audio for transcription. */
  stop(): void;
  /** Stop recording and discard the audio (no transcription request). Also aborts one in flight. */
  cancel(): void;
  /** Clear an error and return to idle. */
  dismiss(): void;
  dispose(): void;
}

export function createRecorder(deps: RecorderDeps | null, opts: RecorderOptions): Recorder {
  const now = deps?.now ?? (() => Date.now());
  const setIv = deps?.setInterval ?? ((fn: () => void, ms: number) => globalThis.setInterval(fn, ms));
  const clearIv = deps?.clearInterval ?? ((id: unknown) => globalThis.clearInterval(id as ReturnType<typeof setInterval>));
  const maxMs = opts.maxMs ?? MAX_RECORDING_MS;
  const minMs = opts.minMs ?? MIN_RECORDING_MS;

  let state: RecorderState = IDLE;
  const listeners = new Set<() => void>();
  // One token per session. Late callbacks of an older session compare it and do nothing.
  let session = 0;
  let stream: RecorderStream | null = null;
  let media: RecorderMedia | null = null;
  let meter: LevelMeter | null = null;
  let timer: unknown = null;
  let chunks: Blob[] = [];
  let startedAt = 0;
  let sttAbort: AbortController | null = null;
  let discard = false;

  const send = (e: RecorderEvent) => {
    const next = reduce(state, e);
    if (next === state) return;
    state = next;
    listeners.forEach((l) => l());
  };

  function release(): void {
    if (timer !== null) { clearIv(timer); timer = null; }
    try { meter?.close(); } catch { /* ignore */ }
    meter = null;
    stream?.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* ignore */ } });
    stream = null;
  }

  async function start(): Promise<void> {
    if (!deps) { send({ type: 'request' }); send({ type: 'fail', error: 'noDevice' }); return; }
    if (state.kind !== 'idle' && !(state.kind === 'error' && state.error !== 'unavailable')) return;
    const my = ++session;
    send({ type: 'request' });
    let s: RecorderStream;
    try {
      s = await deps.getUserMedia({ audio: true });
    } catch (e) {
      if (my === session) send({ type: 'fail', error: classifyMediaError(e) });
      return;
    }
    if (my !== session) { // cancelled while the permission prompt was open
      s.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* ignore */ } });
      return;
    }
    stream = s;
    let rec: RecorderMedia;
    try {
      rec = deps.createRecorder(s, pickMimeType(deps.isTypeSupported));
    } catch {
      release();
      send({ type: 'fail', error: 'failed' });
      return;
    }
    media = rec;
    chunks = [];
    discard = false;
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
    rec.onerror = () => {
      if (my !== session) return;
      release();
      session++;
      send({ type: 'fail', error: 'failed' });
    };
    rec.onstop = () => { void finish(my, rec); };
    try {
      rec.start(100);
    } catch {
      release();
      send({ type: 'fail', error: 'failed' });
      return;
    }
    startedAt = now();
    meter = deps.createLevelMeter?.(s) ?? null;
    send({ type: 'granted' });
    timer = setIv(() => {
      if (my !== session || state.kind !== 'recording') return;
      const elapsed = now() - startedAt;
      if (elapsed >= maxMs) { stop(); return; }
      send({ type: 'tick', elapsedMs: elapsed, level: meter?.read() ?? 0 });
    }, TICK_MS);
  }

  async function finish(my: number, rec: RecorderMedia): Promise<void> {
    if (my !== session) return;
    const elapsed = now() - startedAt;
    const parts = chunks;
    chunks = [];
    const mime = rec.mimeType || parts[0]?.type || 'audio/webm';
    release();
    media = null;
    if (discard) return;
    const blob = new Blob(parts, { type: mime });
    if (elapsed < minMs || blob.size === 0) { send({ type: 'fail', error: 'tooShort' }); return; }
    const ctl = new AbortController();
    sttAbort = ctl;
    try {
      const text = (await opts.transcribe(blob, ctl.signal)).trim();
      if (my !== session || ctl.signal.aborted) return;
      sttAbort = null;
      if (!text) { send({ type: 'fail', error: 'noSpeech' }); return; }
      send({ type: 'done' });
      opts.onTranscript(text);
    } catch (e) {
      if (my !== session || ctl.signal.aborted || isAborted(e)) return;
      sttAbort = null;
      send({ type: 'fail', error: isAiError(e) && e.kind === 'unavailable' ? 'unavailable' : 'failed' });
    }
  }

  function stop(): void {
    if (state.kind !== 'recording' || !media) return;
    if (timer !== null) { clearIv(timer); timer = null; }
    send({ type: 'stopped' }); // the state changes before the recorder flushes, so the UI reacts at once
    if (media.state !== 'inactive') {
      try { media.stop(); } catch { void finish(session, media); }
    } else {
      void finish(session, media);
    }
  }

  function cancel(): void {
    const had = state.kind !== 'idle';
    session++; // invalidates every pending callback of the old session
    discard = true;
    sttAbort?.abort();
    sttAbort = null;
    if (media && media.state !== 'inactive') {
      media.ondataavailable = null;
      media.onstop = null;
      try { media.stop(); } catch { /* ignore */ }
    }
    media = null;
    chunks = [];
    release();
    if (had) send({ type: 'cancel' });
  }

  return {
    getState: () => state,
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    start,
    stop,
    cancel,
    dismiss: () => send({ type: 'dismiss' }),
    dispose: cancel,
  };
}

/** "0:07" style time for the recording timer. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
