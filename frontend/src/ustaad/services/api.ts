// The one client for the Ustaad AI endpoints (/api/ustaad/*). Task 11.5.
//
//  - Typed functions: chat, stt, tts, translate, scoreQuiz, health. Each takes an optional AbortSignal.
//  - Every request has a 30 s timeout, combined with the caller's signal.
//  - Failures reject with an AiError { kind, code, retryable, retryAfterSeconds }. An abort rejects with
//    kind 'aborted': callers ignore it and never show it.
//  - Only one automatic retry exists: after a network error, for idempotent calls, while the browser is online.
//  - Failures and successes are reported to the shared AI status store (aiStatusStore).
//  - The backend's typed errors (503 provider_unavailable, 429 rate limits, 504 timeout, 413/415/422) map to kinds.
import { getApiBase } from '../../lib/apiBase';
import { markAvailable, markOffline, markRateLimited, markUnavailable, noteAiFailure } from './aiStatusStore';

export type AiLang = 'en-IN' | 'hi-IN' | 'ta-IN';
export type AiErrorKind = 'offline' | 'timeout' | 'rateLimited' | 'unavailable' | 'invalid' | 'aborted' | 'server';

export const AI_TIMEOUT_MS = 30_000;
export const RETRY_DELAY_MS = 300;

export class AiError extends Error {
  readonly kind: AiErrorKind;
  /** Backend code (insufficient_credits, auth, not_configured, network, upstream_error, too_many_requests ...). */
  readonly code?: string;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;
  readonly status?: number;
  constructor(kind: AiErrorKind, o: { code?: string; retryable?: boolean; retryAfterSeconds?: number; status?: number } = {}) {
    super(`ai ${kind}${o.code ? `: ${o.code}` : ''}`);
    this.name = 'AiError';
    this.kind = kind;
    this.code = o.code;
    this.retryable = o.retryable ?? (kind === 'timeout' || kind === 'rateLimited' || kind === 'offline' || kind === 'server');
    this.retryAfterSeconds = o.retryAfterSeconds;
    this.status = o.status;
  }
}
export const isAiError = (e: unknown): e is AiError => e instanceof AiError;
/** True for an error callers must ignore: the request was cancelled on purpose. */
export const isAborted = (e: unknown): boolean =>
  (isAiError(e) && e.kind === 'aborted') || (e instanceof Error && e.name === 'AbortError');

// ── Configuration (tests replace the pieces) ──────────────────────────────────

interface Config {
  fetch: typeof fetch;
  isOnline: () => boolean;
  timeoutMs: number;
  retryDelayMs: number;
}
const defaults = (): Config => ({
  fetch: (...a) => globalThis.fetch(...a),
  isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
  timeoutMs: AI_TIMEOUT_MS,
  retryDelayMs: RETRY_DELAY_MS,
});
let cfg: Config = defaults();

export function configureApi(partial: Partial<Config>): void {
  cfg = { ...cfg, ...partial };
}
export function resetApiForTests(): void {
  cfg = defaults();
}

// ── Core ──────────────────────────────────────────────────────────────────────

export interface CallOptions {
  signal?: AbortSignal;
  /** Overrides the 30 s timeout for this call. */
  timeoutMs?: number;
}

interface Spec<T> {
  path: string;
  init: RequestInit;
  /** Network errors are retried once for idempotent calls. */
  idempotent: boolean;
  parse: (res: Response) => Promise<T>;
  /** False for health, which sets the status itself. */
  reportSuccess?: boolean;
}

const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const h = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(h); resolve(); }, { once: true });
  });

interface ErrorBody { error?: unknown; code?: unknown; retryable?: unknown; retry_after?: unknown }

function retryAfter(res: Response, body: ErrorBody | null): number | undefined {
  const h = res.headers.get('retry-after');
  const fromHeader = h && /^\d+$/.test(h.trim()) ? Number(h) : undefined;
  if (fromHeader !== undefined) return fromHeader;
  return typeof body?.retry_after === 'number' ? body.retry_after : undefined;
}

/** Maps a non-2xx response to an AiError. Reads only the typed error fields, never free text. */
async function errorFor(res: Response): Promise<AiError> {
  let body: ErrorBody | null = null;
  try { body = (await res.json()) as ErrorBody; } catch { /* not JSON */ }
  const error = typeof body?.error === 'string' ? body.error : '';
  let code = typeof body?.code === 'string' ? body.code : undefined;
  const retryable = typeof body?.retryable === 'boolean' ? body.retryable : undefined;
  const s = res.status;
  const o = { code, retryable, status: s };

  if (s === 402) return new AiError('unavailable', { ...o, code: code ?? 'insufficient_credits', retryable: false });
  if (s === 401 || s === 403) return new AiError('unavailable', { ...o, code: code ?? 'auth', retryable: false });
  if (s === 429 || error === 'provider_rate_limited' || error === 'rate_limited') {
    code = code ?? (error === 'rate_limited' ? 'too_many_requests' : 'rate_limited');
    return new AiError('rateLimited', { ...o, code, retryable: retryable ?? true, retryAfterSeconds: retryAfter(res, body) });
  }
  if (s === 504 || s === 408 || error === 'timeout') return new AiError('timeout', { ...o, code: code ?? 'timeout', retryable: retryable ?? true });
  if (s === 413 || s === 415 || s === 422 || s === 400 || error === 'invalid_request' || error === 'payload_too_large' || error === 'unsupported_media_type') {
    return new AiError('invalid', { ...o, retryable: false });
  }
  if (error === 'provider_unavailable' || s === 503) return new AiError('unavailable', { ...o, code: code ?? 'upstream_error', retryable: retryable ?? true });
  return new AiError('server', { ...o, retryable: retryable ?? s >= 500 });
}

function report(e: AiError): void {
  if (e.kind !== 'aborted' && e.kind !== 'invalid') noteAiFailure();
  if (e.kind === 'rateLimited') markRateLimited(e.retryAfterSeconds ?? 30);
  else if (e.kind === 'offline' && e.code !== 'network') markOffline();
  else if (e.kind === 'unavailable') markUnavailable(e.code ?? 'unavailable');
  else if (e.kind === 'offline') markUnavailable('network');
}

async function call<T>(spec: Spec<T>, opts: CallOptions = {}): Promise<T> {
  const { signal } = opts;
  const timeoutMs = opts.timeoutMs ?? cfg.timeoutMs;
  const fail = (e: AiError): never => {
    report(e);
    throw e;
  };

  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw new AiError('aborted', { retryable: false });
    if (!cfg.isOnline()) fail(new AiError('offline', { code: 'offline' }));

    const ctl = new AbortController();
    let timedOut = false;
    const onAbort = () => ctl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, timeoutMs);
    try {
      const res = await cfg.fetch(spec.path.replace(/^\/api\//, getApiBase() + '/'), { ...spec.init, signal: ctl.signal });
      if (!res.ok) fail(await errorFor(res));
      const value = await spec.parse(res);
      if (spec.reportSuccess !== false) markAvailable();
      return value;
    } catch (e) {
      if (isAiError(e)) throw e;
      if (signal?.aborted) throw new AiError('aborted', { retryable: false });
      if (timedOut) fail(new AiError('timeout', { code: 'timeout' }));
      // A network error (fetch rejected, or the body could not be read).
      if (spec.idempotent && attempt === 0 && cfg.isOnline()) {
        await sleep(cfg.retryDelayMs, signal);
        continue;
      }
      return fail(new AiError('offline', { code: 'network' }));
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }
}

const jsonInit = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

async function readJson<T extends object>(res: Response): Promise<T> {
  let d: unknown;
  try { d = await res.json(); } catch (e) {
    // A body cut off by a dropped connection is a network error; malformed JSON is a server fault.
    if (e instanceof SyntaxError) throw new AiError('server', { code: 'bad_response', retryable: false });
    throw e;
  }
  if (!d || typeof d !== 'object') throw new AiError('server', { code: 'bad_response', retryable: false });
  return d as T;
}

// ── Public functions ──────────────────────────────────────────────────────────

/** Lesson and circuit context for the tutor. Every field is optional; the backend truncates long values. */
export interface ChatContext {
  board?: string;
  components?: string[];
  wires?: string[];
  sketch?: string;
  compile_error?: string;
  lesson_title?: string;
  step_type?: string;
  current_step?: string;
  running?: boolean;
  mistakes?: string[];
  previous_answers?: string[];
  // Added in task 11.12 (see core/tutorContext.ts).
  course?: string;
  module?: string;
  step_heading?: string;
  step_objective?: string;
  lang?: string;
  request_kind?: string;
  selected_code?: string;
}
export interface ChatRequest {
  message: string;
  lang: AiLang;
  context?: ChatContext;
}

/** Tutor reply text. Not retried automatically (a model call costs money). */
export async function chat(req: ChatRequest, opts?: CallOptions): Promise<string> {
  return call(
    {
      path: '/api/ustaad/chat',
      init: jsonInit({ message: req.message, lang: req.lang, context: req.context ?? {} }),
      idempotent: false,
      parse: async (res) => {
        const d = await readJson<{ reply?: unknown }>(res);
        if (typeof d.reply !== 'string' || !d.reply.trim()) throw new AiError('server', { code: 'empty_reply', retryable: true });
        return d.reply;
      },
    },
    opts,
  );
}

/** Transcript of a recording. */
export async function stt(blob: Blob, lang: AiLang, opts?: CallOptions): Promise<string> {
  const fd = new FormData();
  // The extension follows the container the browser recorded (Safari records mp4, Firefox ogg).
  const ext = /mp4|aac/i.test(blob.type) ? 'mp4' : /ogg/i.test(blob.type) ? 'ogg' : 'webm';
  fd.append('audio', blob, `speech.${ext}`);
  fd.append('lang', lang);
  return call(
    {
      path: '/api/ustaad/stt',
      init: { method: 'POST', body: fd },
      idempotent: false,
      parse: async (res) => {
        const d = await readJson<{ transcript?: unknown }>(res);
        return typeof d.transcript === 'string' ? d.transcript : '';
      },
    },
    opts,
  );
}

/** Speech audio (WAV bytes) for `text`. */
export async function tts(text: string, lang: AiLang, opts?: CallOptions): Promise<ArrayBuffer> {
  return call(
    {
      path: '/api/ustaad/tts',
      init: jsonInit({ text, lang }),
      idempotent: true,
      parse: async (res) => {
        const type = res.headers.get('content-type') ?? '';
        if (!/^audio\/|octet-stream/i.test(type)) throw new AiError('server', { code: 'not_audio', retryable: false });
        return res.arrayBuffer();
      },
    },
    opts,
  );
}

/** English text translated to `lang` (Mayura). The caller protects code and pin names first. */
export async function translate(text: string, lang: AiLang, opts?: CallOptions): Promise<string> {
  return call(
    {
      path: '/api/ustaad/translate',
      init: jsonInit({ text, target_lang: lang }),
      idempotent: true,
      parse: async (res) => {
        const d = await readJson<{ translated?: unknown; error?: unknown }>(res);
        if (d.error || typeof d.translated !== 'string' || !d.translated.trim()) {
          throw new AiError('server', { code: 'bad_response', retryable: false });
        }
        return d.translated;
      },
    },
    opts,
  );
}

export interface ScoreQuizRequest {
  question: string;
  answer: string;
  expected_keywords: string[];
}

/** Search course topics by meaning using Sarvam Token Factory embeddings. */
export async function searchTopics(query: string, documents: { id: string; text: string }[], opts?: CallOptions): Promise<string[]> {
  return call({
    path: '/api/ustaad/topic-search',
    init: jsonInit({ query, documents }),
    idempotent: false,
    parse: async (res) => {
      const data = await readJson<{ ids?: unknown }>(res);
      if (!Array.isArray(data.ids) || !data.ids.every((id) => typeof id === 'string')) throw new AiError('server');
      return data.ids as string[];
    },
  }, opts);
}
export interface ScoreQuizResult {
  correct: boolean;
  score: number;
  /** The backend graded with keywords because the model was unavailable. */
  fallback?: boolean;
}

export async function scoreQuiz(req: ScoreQuizRequest, opts?: CallOptions): Promise<ScoreQuizResult> {
  return call(
    {
      path: '/api/ustaad/score-quiz',
      init: jsonInit(req),
      idempotent: true,
      parse: async (res) => {
        const d = await readJson<Partial<ScoreQuizResult>>(res);
        if (typeof d.correct !== 'boolean') throw new AiError('server', { code: 'bad_response', retryable: false });
        return { correct: d.correct, score: typeof d.score === 'number' ? d.score : 0, ...(d.fallback ? { fallback: true } : {}) };
      },
    },
    opts,
  );
}

/** True when the backend has AI configured. Updates the shared AI status. */
export async function health(opts?: CallOptions): Promise<boolean> {
  if (import.meta.env.MODE === 'pages' && getApiBase() === '/api') {
    markUnavailable('not_configured');
    return false;
  }
  const ok = await call(
    {
      path: '/api/ustaad/health',
      init: { method: 'GET' },
      idempotent: true,
      reportSuccess: false,
      parse: async (res) => {
        const j = await readJson<{ ai_available?: unknown; reason?: unknown }>(res);
        return { ok: j.ai_available === true, reason: typeof j.reason === 'string' ? j.reason : 'not_configured' };
      },
    },
    opts,
  );
  if (ok.ok) markAvailable();
  else markUnavailable(ok.reason);
  return ok.ok;
}
