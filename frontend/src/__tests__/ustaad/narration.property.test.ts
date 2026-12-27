import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { configureApi, resetApiForTests } from '../../ustaad/services/api';
import {
  createBrowserProvider,
  createNarration,
  createSarvamProvider,
  type Narration,
  type NarrationLang,
  type SpeechSynthLike,
} from '../../ustaad/services/narration';

// Feature: ustaad-learning-platform, Property 29: At most one narration plays
// **Validates: Requirements 21.1, 21.2**

const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const LANGS: NarrationLang[] = ['en-IN', 'hi-IN', 'ta-IN'];

type Op =
  | { t: 'play'; lang: NarrationLang; words: number }
  | { t: 'stop' }
  | { t: 'pause' }
  | { t: 'resume' }
  | { t: 'resolve'; i: number }
  | { t: 'reject'; i: number }
  | { t: 'finish' }
  | { t: 'advance' };

const arbOps = fc.array(
  fc.oneof(
    { weight: 5, arbitrary: fc.record({ t: fc.constant('play' as const), lang: fc.constantFrom(...LANGS), words: fc.integer({ min: 1, max: 40 }) }) },
    { weight: 2, arbitrary: fc.constant({ t: 'stop' } as Op) },
    { weight: 1, arbitrary: fc.constant({ t: 'pause' } as Op) },
    { weight: 1, arbitrary: fc.constant({ t: 'resume' } as Op) },
    { weight: 5, arbitrary: fc.record({ t: fc.constant('resolve' as const), i: fc.nat(10) }) },
    { weight: 1, arbitrary: fc.record({ t: fc.constant('reject' as const), i: fc.nat(10) }) },
    { weight: 2, arbitrary: fc.constant({ t: 'finish' } as Op) },
    { weight: 1, arbitrary: fc.constant({ t: 'advance' } as Op) },
  ),
  { minLength: 1, maxLength: 30 },
);

const noopPrefs = (provider: 'auto' | 'browser') => ({
  getAuto: () => true,
  getSpeed: () => 1,
  setSpeed: () => {},
  getProvider: () => provider,
  setProvider: () => {},
});

// ── Sarvam / Web Audio ───────────────────────────────────────────────────────

describe('Property 29: At most one narration plays (Sarvam provider)', () => {
  it('never has two active sources, and never starts a superseded or stopped play', async () => {
    await fc.assert(
      fc.asyncProperty(arbOps, async (ops) => {
        let validText: string | null = null; // text of the play that may start a source right now
        const violations: string[] = [];

        class Source {
          playbackRate = { value: 1 };
          buffer: { text: string } | null = null;
          onended: (() => void) | null = null;
          started = false; stopped = false; ended = false;
          connect() {}
          disconnect() {}
          start() {
            this.started = true;
            if (this.buffer?.text !== validText) violations.push(`started ${this.buffer?.text} while valid is ${validText}`);
          }
          stop() { this.stopped = true; }
          get active() { return this.started && !this.stopped && !this.ended; }
        }
        const sources: Source[] = [];
        const ctx = {
          state: 'running' as AudioContextState,
          destination: {},
          async decodeAudioData(b: ArrayBuffer) { return { text: new TextDecoder().decode(b) }; },
          createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }),
          createBufferSource() { const s = new Source(); sources.push(s); return s; },
          async suspend() { ctx.state = 'suspended'; },
          async resume() { ctx.state = 'running'; },
        };

        const pending: { text: string; resolve: (r: unknown) => void; reject: (e: unknown) => void; done: boolean }[] = [];
        const fetchFn = (_u: string, init: RequestInit) =>
          new Promise((resolve, reject) => {
            const text = JSON.parse(init.body as string).text as string;
            const p = {
              text, done: false,
              resolve: (r: unknown) => { p.done = true; resolve(r); },
              reject: (e: unknown) => { p.done = true; reject(e); },
            };
            pending.push(p);
            init.signal?.addEventListener('abort', () => p.reject(new DOMException('aborted', 'AbortError')));
          });

        let clock = 1_000_000;
        configureApi({ fetch: fetchFn as unknown as typeof fetch, isOnline: () => true, retryDelayMs: 1 });
        const service: Narration = createNarration({
          provider: createSarvamProvider({
            createAudioContext: () => ctx as unknown as AudioContext,
          }),
          notifyUnavailable: () => {},
          now: () => clock,
          cooldownMs: 60_000,
          prefs: noopPrefs('auto'),
        });

        const live = () => sources.filter((s) => s.active).length;
        let n = 0;
        try {
          for (const op of ops) {
            switch (op.t) {
              case 'play': {
                const text = `word${++n}x ` + 'alpha '.repeat(op.words);
                validText = text.trim();
                void service.play(text, op.lang).catch(() => {});
                break;
              }
              case 'stop':
                service.stop();
                validText = null;
                expect(live()).toBe(0); // after stop no source is active
                break;
              case 'pause': void service.pause(); break;
              case 'resume': void service.resume(); break;
              case 'resolve': {
                const open = pending.filter((p) => !p.done);
                const p = open[op.i % Math.max(open.length, 1)];
                p?.resolve({
                  ok: true, status: 200,
                  headers: { get: () => 'audio/wav' },
                  arrayBuffer: async () => new TextEncoder().encode(p.text).buffer,
                });
                break;
              }
              case 'reject': {
                const open = pending.filter((p) => !p.done);
                open[op.i % Math.max(open.length, 1)]?.reject(new TypeError('network'));
                break;
              }
              case 'finish': {
                const s = sources.find((x) => x.active);
                if (s) { s.ended = true; s.onended?.(); }
                break;
              }
              case 'advance': clock += 61_000; break;
            }
            await flush();
            expect(live()).toBeLessThanOrEqual(1);
          }
          expect(violations).toEqual([]);
          service.stop();
          expect(live()).toBe(0);
        } finally {
          service.dispose();
          resetApiForTests();
        }
      }),
      { numRuns: 100 },
    );
  }, 60_000);
});

// ── Browser speechSynthesis ──────────────────────────────────────────────────

describe('Property 29: At most one narration plays (browser provider)', () => {
  it('never has two active utterances, and never speaks a superseded or stopped play', async () => {
    await fc.assert(
      fc.asyncProperty(arbOps, fc.boolean(), async (ops, voicesReady) => {
        let validMarker: string | null = null;
        const violations: string[] = [];
        interface U { text: string; onend: (() => void) | null; onerror: (() => void) | null; voice: unknown; lang: string; rate: number; volume: number }
        let active: U[] = [];
        let voices: SpeechSynthesisVoice[] = voicesReady ? ['en-IN', 'hi-IN'].map((lang) => ({ lang, name: lang }) as unknown as SpeechSynthesisVoice) : [];
        const listeners = new Set<() => void>();
        const synth: SpeechSynthLike = {
          getVoices: () => voices,
          speak(u) {
            const x = u as unknown as U;
            if (validMarker === null || !x.text.includes(validMarker)) violations.push(`spoke "${x.text}" while valid is ${validMarker}`);
            active.push(x);
          },
          cancel() { active = []; },
          pause() {}, resume() {},
          addEventListener: (_t, fn) => { listeners.add(fn); },
          removeEventListener: (_t, fn) => { listeners.delete(fn); },
        };

        const service: Narration = createNarration({
          provider: createSarvamProvider({
            createAudioContext: () => ({ state: 'running' }) as unknown as AudioContext,
          }),
          browserProvider: createBrowserProvider({
            getSynth: () => synth,
            createUtterance: (text) => ({ text, voice: null, lang: '', rate: 1, volume: 1, onend: null, onerror: null }) as unknown as SpeechSynthesisUtterance,
            voicesTimeoutMs: 5,
          }),
          notifyUnavailable: () => {},
          prefs: noopPrefs('browser'),
        });

        let n = 0;
        try {
          for (const op of ops) {
            switch (op.t) {
              case 'play': {
                const marker = `w${++n}x`;
                validMarker = marker;
                const text = Array.from({ length: Math.ceil(op.words / 4) }, () => `${marker} one two three.`).join(' ');
                void service.play(text, op.lang).catch(() => {});
                break;
              }
              case 'stop':
                service.stop();
                validMarker = null;
                expect(active.length).toBe(0);
                break;
              case 'pause': void service.pause(); break;
              case 'resume': void service.resume(); break;
              case 'resolve': // the engine reports the voice list
                voices = ['en-IN', 'hi-IN'].map((lang) => ({ lang, name: lang }) as unknown as SpeechSynthesisVoice);
                [...listeners].forEach((l) => l());
                break;
              case 'reject': { // the engine errors on the active utterance
                const u = active.shift();
                u?.onerror?.();
                break;
              }
              case 'finish': {
                const u = active.shift(); // finished utterances leave the engine before onend
                u?.onend?.();
                break;
              }
              case 'advance': await new Promise((r) => setTimeout(r, 8)); break;
            }
            await flush();
            expect(active.length).toBeLessThanOrEqual(1);
          }
          expect(violations).toEqual([]);
          service.stop();
          expect(active.length).toBe(0);
        } finally {
          service.dispose();
          resetApiForTests();
        }
      }),
      { numRuns: 100 },
    );
  }, 60_000);
});
