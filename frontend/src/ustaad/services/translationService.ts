// Lesson text translation through the backend (Sarvam Mayura), task 11.8.
//
// Order of work for every call: memory -> IndexedDB (CacheRepo) -> network. Only a complete,
// verified translation is cached. Failures are never cached.
//
//  - protected tokens: code, pins, identifiers, units ... never reach the translator (core/translationProtect)
//  - segments: text is sent in pieces of at most 900 characters
//  - de-duplication: identical in-flight requests share one fetch; the fetch is aborted only when
//    every caller has aborted
//  - requests: through services/api.ts (30 s timeout, one retry after a network error, none after a provider error)
//  - circuit breaker: after a provider or network failure further requests are skipped for a short
//    time and the English text is returned with `error`. One notice is shown. `resetTranslationBreaker`
//    (the "Retry translation" action) closes it.
import { ustaadI18n } from '../i18n/instance';
import { needsTranslation, protect, restore, restoreChecked, segment } from '../core/translationProtect';
import { notifications } from './notifications';
import { isAiBlocked } from './aiStatusStore';
import { configureApi, isAborted, isAiError, resetApiForTests, translate as apiTranslate } from './api';
import { initStorage } from './storage/db';
import { bundledStep } from '../lessons/bundledSteps';
import { translationKey, type CacheRepo } from './storage/types';

export type TranslateLang = 'en-IN' | 'hi-IN' | 'ta-IN';
export type TranslateErrorKind = 'offline' | 'unavailable' | 'timeout' | 'network' | 'aborted' | 'invalid';

export interface TranslateResult {
  text: string;
  /** original: no translation needed (English or empty). fallback: English shown because translating failed. */
  source: 'cache' | 'network' | 'fallback' | 'original' | 'bundled';
  error?: TranslateErrorKind;
  /** Some segments came back without their protected tokens and are shown in English. Not cached. */
  partial?: boolean;
}

export interface TranslateOptions {
  /** Cache key; defaults to a key derived from the language and the text. */
  key?: string;
  signal?: AbortSignal;
}

interface Config {
  cache: () => Promise<CacheRepo>;
  now: () => number;
  /** How long the breaker stays open after a failure. */
  breakerMs: number;
  timeoutMs: number;
  isOnline: () => boolean;
}

const defaults = (): Config => ({
  cache: async () => (await initStorage()).cache,
  now: () => Date.now(),
  breakerMs: 30_000,
  timeoutMs: 30_000,
  isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
});

let cfg: Config = defaults();
const memo = new Map<string, string>();
interface Flight {
  promise: Promise<TranslateResult>;
  ctl: AbortController;
  waiters: number;
}
const inflight = new Map<string, Flight>();
let breakerUntil = 0;
let breakerNotified = false;
const breakerListeners = new Set<() => void>();

/** Test hook: replace parts of the configuration. */
export function configureTranslation(
  partial: Partial<Config> & { fetchImpl?: typeof fetch; retryDelayMs?: number },
): void {
  const { fetchImpl, retryDelayMs, ...own } = partial;
  cfg = { ...cfg, ...own };
  // The network settings belong to the shared AI client.
  configureApi({
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
    ...(retryDelayMs !== undefined ? { retryDelayMs } : {}),
    ...(own.isOnline ? { isOnline: own.isOnline } : {}),
  });
}
/** Test hook: forget every cache, in-flight request and the breaker, and restore defaults. */
export function resetTranslationForTests(): void {
  cfg = defaults();
  resetApiForTests();
  memo.clear();
  inflight.clear();
  breakerUntil = 0;
  breakerNotified = false;
}

// ── Keys ──────────────────────────────────────────────────────────────────────

function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}
/** Content-addressed key for text that has no lesson identity (messages, quiz text, explanations). */
export const contentKey = (text: string, lang: TranslateLang): string => `txt:${lang}:${text.length}:${fnv1a(text)}`;
export const stepFieldKey = translationKey;

/** Synchronous read of a translation already fetched in this page session. */
export const peekTranslation = (key: string): string | undefined => memo.get(key);

// ── Circuit breaker ───────────────────────────────────────────────────────────

export const isTranslationUnavailable = (): boolean => cfg.now() < breakerUntil;
export function onTranslationBreakerChange(fn: () => void): () => void {
  breakerListeners.add(fn);
  return () => breakerListeners.delete(fn);
}
/** The "Retry translation" action: allow requests again. */
export function resetTranslationBreaker(): void {
  breakerUntil = 0;
  breakerNotified = false;
  breakerListeners.forEach((f) => f());
}
function openBreaker(kind: TranslateErrorKind): void {
  breakerUntil = cfg.now() + cfg.breakerMs;
  if (!breakerNotified) {
    breakerNotified = true;
    // The tutor's AI status card already explains an AI outage; a toast would only repeat it.
    if (!isAiBlocked()) notifications.notify({
      key: 'translation-unavailable',
      severity: 'warning',
      title: ustaadI18n.t(kind === 'offline' ? 'translation.offline' : 'translation.unavailable'),
    });
  }
  breakerListeners.forEach((f) => f());
}

// ── Network ───────────────────────────────────────────────────────────────────

type SegmentResult = { ok: true; text: string } | { ok: false; kind: TranslateErrorKind };

/** One segment through the shared AI client (30 s timeout, one network retry, status reporting). */
async function requestSegment(text: string, lang: TranslateLang, flight: AbortSignal): Promise<SegmentResult> {
  try {
    return { ok: true, text: await apiTranslate(text, lang, { signal: flight, timeoutMs: cfg.timeoutMs }) };
  } catch (e) {
    if (flight.aborted || isAborted(e)) return { ok: false, kind: 'aborted' };
    if (isAiError(e)) {
      if (e.kind === 'offline') return { ok: false, kind: e.code === 'network' ? 'network' : 'offline' };
      if (e.kind === 'timeout') return { ok: false, kind: 'timeout' };
      if (e.kind === 'invalid') return { ok: false, kind: 'invalid' };
    }
    return { ok: false, kind: 'unavailable' };
  }
}
// ── Public API ────────────────────────────────────────────────────────────────

const fallback = (text: string, error: TranslateErrorKind): TranslateResult => ({ text, source: 'fallback', error });

async function run(text: string, lang: TranslateLang, key: string, flight: AbortSignal): Promise<TranslateResult> {
  if (isTranslationUnavailable()) return fallback(text, 'unavailable');
  if (!cfg.isOnline()) return fallback(text, 'offline');
  const p = protect(text);
  const segs = segment(p.text);
  const results = await Promise.all(
    segs.map((s) => (needsTranslation(s.text) ? requestSegment(s.text, lang, flight) : Promise.resolve<SegmentResult>({ ok: true, text: s.text }))),
  );
  if (flight.aborted) return fallback(text, 'aborted');
  const failed = results.find((r): r is { ok: false; kind: TranslateErrorKind } => !r.ok);
  if (failed) {
    if (failed.kind !== 'invalid') openBreaker(failed.kind);
    return fallback(text, failed.kind);
  }
  let partial = false;
  let out = '';
  segs.forEach((s, i) => {
    const r = results[i] as { ok: true; text: string };
    const checked = restoreChecked(r.text, p.tokens, s.text);
    if (checked.ok) out += checked.text;
    else {
      partial = true;
      out += restore(s.text, p.tokens); // the translator lost a protected token: show English for this segment
    }
    out += s.sep;
  });
  if (!partial) {
    memo.set(key, out);
    try { await (await cfg.cache()).put(key, out); } catch { /* the translation is still shown */ }
  }
  return { text: out, source: 'network', ...(partial ? { partial: true } : {}) };
}

function join(key: string, text: string, lang: TranslateLang, signal?: AbortSignal): Promise<TranslateResult> {
  let f = inflight.get(key);
  if (!f) {
    const ctl = new AbortController();
    const flight: Flight = { ctl, waiters: 0, promise: undefined as unknown as Promise<TranslateResult> };
    flight.promise = run(text, lang, key, ctl.signal).finally(() => {
      if (inflight.get(key) === flight) inflight.delete(key);
    });
    inflight.set(key, flight);
    f = flight;
  }
  const flight = f;
  flight.waiters++;
  return new Promise((resolve) => {
    let done = false;
    const onAbort = () => {
      if (done) return;
      done = true;
      flight.waiters--;
      if (flight.waiters === 0) {
        if (inflight.get(key) === flight) inflight.delete(key);
        flight.ctl.abort();
      }
      resolve(fallback(text, 'aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    void flight.promise.then((r) => {
      if (done) return;
      done = true;
      flight.waiters--;
      signal?.removeEventListener('abort', onAbort);
      resolve(r);
    });
  });
}

/** Translates English lesson text. Never throws: failures return the English text with `error`. */
export async function translateText(text: string, lang: TranslateLang, opts: TranslateOptions = {}): Promise<TranslateResult> {
  if (lang === 'en-IN' || !text.trim()) return { text, source: 'original' };
  const { signal } = opts;
  if (signal?.aborted) return fallback(text, 'aborted');
  const key = opts.key ?? contentKey(text, lang);
  const hot = memo.get(key);
  if (hot !== undefined) return { text: hot, source: 'cache' };
  try {
    const hit = await (await cfg.cache()).get(key);
    if (hit?.text) {
      memo.set(key, hit.text);
      return { text: hit.text, source: 'cache' };
    }
  } catch { /* an unreadable cache is a miss */ }
  if (signal?.aborted) return fallback(text, 'aborted');
  return join(key, text, lang, signal);
}

export interface StepFields {
  lessonId: string;
  step: number;
  contentVersion: number;
  heading: string;
  content: string;
}

/** Heading and content of one step (the two fields shown at once). */
export async function translateStep(
  s: StepFields,
  lang: TranslateLang,
  signal?: AbortSignal,
): Promise<{ heading: TranslateResult; content: TranslateResult }> {
  // Hand-written text shipped with the app: no network, no cache.
  const own = bundledStep(s.lessonId, s.step, s.contentVersion, lang);
  if (own) return { heading: { text: own.heading, source: 'bundled' }, content: { text: own.content, source: 'bundled' } };
  const [heading, content] = await Promise.all([
    translateText(s.heading, lang, { signal, key: stepFieldKey(s.lessonId, s.step, 'heading', lang, s.contentVersion) }),
    translateText(s.content, lang, { signal, key: stepFieldKey(s.lessonId, s.step, 'content', lang, s.contentVersion) }),
  ]);
  return { heading, content };
}
