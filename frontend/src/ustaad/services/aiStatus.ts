// The shared AI status: whether AI actions (tutor chat, voice, translation, quiz grading) can work right now.
//
//  - `ensureAiStatus()` runs /health once, lazily (the first component that needs the status calls it),
//    and starts listening to the browser's online/offline events.
//  - api.ts reports every success and failure into the store (credits/auth/not_configured/network
//    -> unavailable until a re-check; offline; success -> available).
//  - `recheckAiStatus()` is the Retry action: it asks /health again.
// Core features never depend on this status.
import { health } from './api';
import { markOffline, markUnknown, type AiStatus } from './aiStatusStore';

export { getAiStatus, subscribeAiStatus, isAiBlocked, mayAutoCallAi, resetAiStatusForTests } from './aiStatusStore';
export type { AiStatus } from './aiStatusStore';

let started = false;
let checking: Promise<void> | null = null;

const browserOnline = (): boolean => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

/** Asks /health. Never throws; the status store holds the result. */
export function recheckAiStatus(): Promise<void> {
  if (checking) return checking;
  if (!browserOnline()) {
    markOffline();
    return Promise.resolve();
  }
  checking = health()
    .then(() => undefined)
    .catch(() => undefined) // api.ts has already put the failure into the store
    .finally(() => { checking = null; });
  return checking;
}

function onOnline(): void {
  markUnknown();
  void recheckAiStatus();
}

/** First call: start listening and check /health once. Later calls do nothing. */
export function ensureAiStatus(): void {
  if (started) return;
  started = true;
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', markOffline);
  }
  void recheckAiStatus();
}

/** Test hook. */
export function resetAiStatusServiceForTests(): void {
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', markOffline);
  }
  started = false;
  checking = null;
}

/** Which AI notice fits the status, or null when the AI is usable (or not yet known). */
export type AiNoticeVariant = 'credits' | 'auth' | 'unreachable' | 'offline' | 'rateLimited' | 'notConfigured';

export function aiNoticeVariant(s: AiStatus): AiNoticeVariant | null {
  if (s.state === 'offline') return 'offline';
  if (s.state !== 'unavailable') return null;
  switch (s.reason) {
    case 'insufficient_credits': return 'credits';
    case 'auth': return 'auth';
    case 'not_configured': return 'notConfigured';
    case 'rate_limited':
    case 'too_many_requests': return 'rateLimited';
    default: return 'unreachable';
  }
}

/** A learner-visible reason for the current blocked state, as an i18n key. */
export function aiStatusMessageKey(s: AiStatus): string | null {
  if (s.state === 'offline') return 'ai.status.offline';
  if (s.state !== 'unavailable') return null;
  if (s.reason === 'insufficient_credits' || s.reason === 'auth' || s.reason === 'not_configured') return 'ai.status.unavailable';
  return 'ai.status.unreachable';
}
