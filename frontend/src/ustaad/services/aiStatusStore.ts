// The shared AI availability state. A plain external store (no React, no imports), so that api.ts can
// report into it and aiStatus.ts / useAiStatus can read it without an import cycle.
//
//   unknown      nothing has been learned yet (before the first /health answer)
//   available    the last check or call succeeded
//   unavailable  the backend or provider cannot serve AI right now (`reason` is a backend code such as
//                insufficient_credits, auth, not_configured, network, upstream_error); stays until a re-check
//   offline      the browser reports no connection
//
// Core features (steps, circuit validation, authored hints, deterministic quizzes) never read this store.
export type AiStatus =
  | { state: 'unknown' }
  | { state: 'available' }
  | { state: 'unavailable'; reason: string; /** Epoch ms when a rate limit ends (reason rate_limited). */ until?: number }
  | { state: 'offline' };

let status: AiStatus = { state: 'unknown' };
const listeners = new Set<() => void>();

export const getAiStatus = (): AiStatus => status;

export function subscribeAiStatus(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function set(next: AiStatus): void {
  const prev = status as { reason?: string; until?: number };
  const same = next.state === status.state && (next.state !== 'unavailable' || (prev.reason === next.reason && prev.until === (next as { until?: number }).until));
  if (same) return;
  status = next;
  listeners.forEach((l) => l());
}

let failures = 0;
let rateTimer: ReturnType<typeof setTimeout> | null = null;
const clearRateTimer = (): void => { if (rateTimer) clearTimeout(rateTimer); rateTimer = null; };

/** Consecutive failed AI calls since the last success. Automatic AI calls stop at 2. */
export const aiFailureCount = (): number => failures;
export const noteAiFailure = (): void => { failures += 1; };
/** False once AI is blocked or has failed twice in a row: callers must not fire AI calls on their own. */
export const mayAutoCallAi = (): boolean => !isAiBlocked() && failures < 2;

export const markAvailable = (): void => { failures = 0; clearRateTimer(); set({ state: 'available' }); };
export const markUnavailable = (reason: string): void => { clearRateTimer(); set({ state: 'unavailable', reason }); };
/** The provider asked us to wait. The status clears itself when the wait is over. */
export function markRateLimited(seconds: number, now: number = Date.now()): void {
  clearRateTimer();
  const until = now + Math.max(1, seconds) * 1000;
  set({ state: 'unavailable', reason: 'rate_limited', until });
  rateTimer = setTimeout(() => {
    rateTimer = null;
    const s = status;
    if (s.state === 'unavailable' && s.until === until) set({ state: 'unknown' });
  }, Math.max(1, seconds) * 1000);
}
export const markOffline = (): void => { clearRateTimer(); set({ state: 'offline' }); };
export const markUnknown = (): void => { clearRateTimer(); set({ state: 'unknown' }); };

/** True when AI actions should be disabled: the state says a request would fail. */
export const isAiBlocked = (s: AiStatus = status): boolean => s.state === 'unavailable' || s.state === 'offline';

export function resetAiStatusForTests(): void {
  failures = 0;
  clearRateTimer();
  status = { state: 'unknown' };
  listeners.clear();
}
