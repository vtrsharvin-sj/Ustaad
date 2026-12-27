import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classifyMediaError, createRecorder, formatElapsed, MAX_RECORDING_MS, pickMimeType, reduce, IDLE,
  type RecorderDeps, type RecorderMedia, type RecorderState,
} from '../../ustaad/services/recorder';
import { AiError } from '../../ustaad/services/api';

class FakeMedia implements RecorderMedia {
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(mime: string) { this.mimeType = mime || 'audio/webm'; }
  start() { this.state = 'recording'; this.ondataavailable?.({ data: new Blob(['x'.repeat(2000)]) }); }
  stop() {
    this.state = 'inactive';
    queueMicrotask(() => this.onstop?.());
  }
}

function setup(over: Partial<RecorderDeps> = {}) {
  let t = 0;
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  const media: FakeMedia[] = [];
  const deps: RecorderDeps = {
    getUserMedia: vi.fn(async () => ({ getTracks: () => tracks })),
    createRecorder: (_s, mime) => { const m = new FakeMedia(mime); media.push(m); return m; },
    isTypeSupported: (m) => m === 'audio/mp4',
    now: () => t,
    ...over,
  };
  const transcribe = vi.fn(async (_b: Blob, _s: AbortSignal) => 'hello world');
  const onTranscript = vi.fn();
  const rec = createRecorder(deps, { transcribe, onTranscript });
  return { rec, deps, tracks, media, transcribe, onTranscript, advance: (ms: number) => { t += ms; vi.advanceTimersByTime(ms); } };
}
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('reduce (pure transitions)', () => {
  it('walks idle -> requesting -> recording -> transcribing -> idle', () => {
    let s: RecorderState = IDLE;
    s = reduce(s, { type: 'request' }); expect(s.kind).toBe('requesting');
    s = reduce(s, { type: 'granted' }); expect(s.kind).toBe('recording');
    s = reduce(s, { type: 'tick', elapsedMs: 1200, level: 0.4 }); expect(s).toEqual({ kind: 'recording', elapsedMs: 1200, level: 0.4 });
    s = reduce(s, { type: 'stopped' }); expect(s.kind).toBe('transcribing');
    s = reduce(s, { type: 'done' }); expect(s.kind).toBe('idle');
  });
  it('ignores events that do not fit, and refuses to restart after "unavailable"', () => {
    expect(reduce(IDLE, { type: 'stopped' })).toBe(IDLE);
    expect(reduce(IDLE, { type: 'tick', elapsedMs: 1, level: 0 })).toBe(IDLE);
    const dead: RecorderState = { kind: 'error', error: 'unavailable' };
    expect(reduce(dead, { type: 'request' })).toBe(dead);
    expect(reduce(dead, { type: 'dismiss' })).toBe(IDLE);
    expect(reduce({ kind: 'error', error: 'denied' }, { type: 'request' }).kind).toBe('requesting');
  });
});

describe('helpers', () => {
  it('picks the first supported container, with an mp4 fallback and an empty default', () => {
    expect(pickMimeType((m) => m.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus');
    expect(pickMimeType((m) => m === 'audio/ogg;codecs=opus')).toBe('audio/ogg;codecs=opus');
    expect(pickMimeType((m) => m === 'audio/mp4')).toBe('audio/mp4');
    expect(pickMimeType(() => false)).toBe('');
    expect(pickMimeType(undefined)).toBe('');
  });
  it('classifies getUserMedia errors', () => {
    expect(classifyMediaError({ name: 'NotAllowedError' })).toBe('denied');
    expect(classifyMediaError({ name: 'NotFoundError' })).toBe('noDevice');
    expect(classifyMediaError({ name: 'NotReadableError' })).toBe('failed');
  });
  it('formats the timer in m:ss', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(65_900)).toBe('1:05');
  });
});

describe('recorder', () => {
  it('records, transcribes and hands over the transcript; tracks are stopped', async () => {
    const { rec, tracks, media, transcribe, onTranscript, advance } = setup();
    await rec.start();
    expect(rec.getState().kind).toBe('recording');
    expect(media[0].mimeType).toBe('audio/mp4'); // Safari-style fallback was chosen
    advance(1500);
    expect(rec.getState()).toMatchObject({ kind: 'recording', elapsedMs: 1500 });
    rec.stop();
    expect(rec.getState().kind).toBe('transcribing');
    await flush();
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(onTranscript).toHaveBeenCalledWith('hello world');
    expect(rec.getState().kind).toBe('idle');
    tracks.forEach((t) => expect(t.stop).toHaveBeenCalled());
  });

  it('maps a denied permission and a missing device to error states, with no tracks left open', async () => {
    const denied = setup({ getUserMedia: vi.fn(async () => { throw { name: 'NotAllowedError' }; }) });
    await denied.rec.start();
    expect(denied.rec.getState()).toEqual({ kind: 'error', error: 'denied' });
    const none = setup({ getUserMedia: vi.fn(async () => { throw { name: 'NotFoundError' }; }) });
    await none.rec.start();
    expect(none.rec.getState()).toEqual({ kind: 'error', error: 'noDevice' });
    // Try again works from an error state.
    denied.rec.dismiss();
    expect(denied.rec.getState().kind).toBe('idle');
  });

  it('reports noDevice when the browser has no recording support at all', async () => {
    const rec = createRecorder(null, { transcribe: async () => '', onTranscript: () => undefined });
    await rec.start();
    expect(rec.getState()).toEqual({ kind: 'error', error: 'noDevice' });
  });

  it('cancel discards the audio: no STT request, tracks stopped, idle', async () => {
    const { rec, tracks, transcribe, onTranscript, advance } = setup();
    await rec.start();
    advance(2000);
    rec.cancel();
    await flush();
    expect(rec.getState().kind).toBe('idle');
    expect(transcribe).not.toHaveBeenCalled();
    expect(onTranscript).not.toHaveBeenCalled();
    tracks.forEach((t) => expect(t.stop).toHaveBeenCalled());
  });

  it('cancel while the permission prompt is open stops the stream that arrives later', async () => {
    let grant!: (s: { getTracks: () => { stop: () => void }[] }) => void;
    const tr = { stop: vi.fn() };
    const { rec } = setup({ getUserMedia: () => new Promise((r) => { grant = r; }) });
    const p = rec.start();
    expect(rec.getState().kind).toBe('requesting');
    rec.cancel();
    grant({ getTracks: () => [tr] });
    await p;
    expect(rec.getState().kind).toBe('idle');
    expect(tr.stop).toHaveBeenCalled();
  });

  it('cancel aborts a transcription in flight and drops its result', async () => {
    let signal!: AbortSignal;
    let resolve!: (s: string) => void;
    const { rec, onTranscript, deps, advance } = setup();
    const r2 = createRecorder(deps, {
      transcribe: (_b, s) => { signal = s; return new Promise<string>((r) => { resolve = r; }); },
      onTranscript,
    });
    await r2.start();
    advance(900);
    r2.stop();
    await flush();
    expect(r2.getState().kind).toBe('transcribing');
    r2.cancel();
    expect(signal.aborted).toBe(true);
    resolve('late');
    await flush();
    expect(onTranscript).not.toHaveBeenCalled();
    expect(r2.getState().kind).toBe('idle');
    void rec;
  });

  it('stops by itself at the maximum length and sends the audio', async () => {
    const { rec, transcribe, advance } = setup();
    await rec.start();
    advance(MAX_RECORDING_MS + 100);
    expect(rec.getState().kind).toBe('transcribing');
    await flush();
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it('does not send a recording shorter than the minimum', async () => {
    const { rec, transcribe, tracks, advance } = setup();
    await rec.start();
    advance(200);
    rec.stop();
    await flush();
    expect(rec.getState()).toEqual({ kind: 'error', error: 'tooShort' });
    expect(transcribe).not.toHaveBeenCalled();
    tracks.forEach((t) => expect(t.stop).toHaveBeenCalled());
  });

  it('shows noSpeech for an empty transcript and "unavailable" for a dead provider, then refuses to restart', async () => {
    const empty = setup();
    const r1 = createRecorder(empty.deps, { transcribe: async () => '  ', onTranscript: empty.onTranscript });
    await r1.start(); empty.advance(900); r1.stop(); await flush();
    expect(r1.getState()).toEqual({ kind: 'error', error: 'noSpeech' });

    const s = setup();
    const getUserMedia = s.deps.getUserMedia as ReturnType<typeof vi.fn>;
    const r2 = createRecorder(s.deps, { transcribe: async () => { throw new AiError('unavailable', { code: 'insufficient_credits' }); }, onTranscript: s.onTranscript });
    await r2.start(); s.advance(900); r2.stop(); await flush();
    expect(r2.getState()).toEqual({ kind: 'error', error: 'unavailable' });
    await r2.start(); // no automatic retry
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(r2.getState()).toEqual({ kind: 'error', error: 'unavailable' });
    r2.dismiss();
    await r2.start();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('dispose (unmount) stops the tracks of a live recording', async () => {
    const { rec, tracks } = setup();
    await rec.start();
    rec.dispose();
    tracks.forEach((t) => expect(t.stop).toHaveBeenCalled());
    expect(rec.getState().kind).toBe('idle');
  });
});
