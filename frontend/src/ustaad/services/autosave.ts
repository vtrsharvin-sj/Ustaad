// Generic autosave engine (task 15.3), shared by topic workspaces and personal projects.
//
// Guarantees:
//  - Changes are saved after a debounce (AUTOSAVE_DELAY_MS) and on demand (flush).
//  - Saves never overlap: they run one after another on a promise chain.
//  - Every save carries a monotonic revision (ms-based, so it also grows across sessions). A save is only
//    reported as done after the write resolved AND a read-back shows the stored revision is at least ours.
//  - "Saved" is never shown while there are newer unsaved changes. A failed save keeps the work dirty,
//    shows 'error', and retries with exponential backoff until it succeeds.
//  - While dirty, a synchronous copy of the work (the journal) is kept in a store that survives a crash
//    (see services/recovery.ts). It is removed only after a verified save.
import type { SaveState } from './saveStatus';

/** Debounce for autosave (requirement 18.6: within 2s). */
export const AUTOSAVE_DELAY_MS = 1500;
export const RETRY_BASE_MS = 2000;
export const RETRY_MAX_MS = 30_000;
/** The journal copy is refreshed at most this often while changes are pending. */
export const JOURNAL_THROTTLE_MS = 500;

export function isQuotaError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const x = e as { name?: unknown; code?: unknown; message?: unknown };
  return (
    x.name === 'QuotaExceededError' ||
    x.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    x.code === 22 ||
    x.code === 1014 ||
    /quota/i.test(String(x.message ?? ''))
  );
}

/** Delay before retry number `attempt` (1-based): 2s, 4s, 8s ... capped at 30s. */
export function retryDelay(attempt: number): number {
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, attempt - 1));
}

export interface AutosaveFailure {
  quota: boolean;
  error: unknown;
  /** Consecutive failures including this one. */
  attempt: number;
}

export interface AutosaveOptions<T> {
  /** Current work, or null when there is nothing to save. */
  capture(): T | null;
  write(snapshot: T, revision: number): Promise<void>;
  /** Revision found in storage for `snapshot`'s record (read-back). null/undefined = not found. */
  readRevision(snapshot: T): Promise<number | null | undefined>;
  /**
   * True when `snapshot` equals what storage already holds (for example the loader only filled in defaults).
   * The change is then settled without a write, so opening something never rewrites it or bumps its date.
   */
  isUnchanged?: (snapshot: T) => boolean;
  /** Synchronous crash-safe copy of unsaved work. */
  journal?: (snapshot: T, revision: number) => void;
  clearJournal?: () => void;
  /** False when saves only reach memory (IndexedDB unavailable): status becomes 'memory', not 'saved'. */
  durable?: () => boolean;
  onStatus: (s: SaveState) => void;
  onFailure?: (f: AutosaveFailure) => void;
  onSuccess?: () => void;
  delayMs?: number;
  nowMs?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

export interface Autosave {
  /** Note that the work changed. Saves after the debounce. */
  markDirty(): void;
  /** Save pending changes now. Resolves when the queue is empty. */
  flush(): Promise<void>;
  /** Refresh the crash-safe copy synchronously (pagehide, hidden tab). */
  journalNow(): void;
  /** Forget pending changes without saving (the workspace is being replaced on purpose). */
  discardPending(): void;
  hasPending(): boolean;
  /** Last revision handed out. */
  revision(): number;
  /** Flush and stop timers. */
  dispose(): Promise<void>;
}

export function createAutosave<T>(o: AutosaveOptions<T>): Autosave {
  const delay = o.delayMs ?? AUTOSAVE_DELAY_MS;
  const nowMs = o.nowMs ?? (() => Date.now());
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = o.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));

  let revision = nowMs();
  let saved = revision;
  let written = 0;
  let attempts = 0;
  let disposed = false;
  let timer: unknown = null;
  let journalTimer: unknown = null;
  /** Serialises writes so a slow earlier save cannot land after a later one. */
  let chain: Promise<void> = Promise.resolve();

  const dirty = (): boolean => revision > saved;
  const cancelSaveTimer = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };
  const cancelJournalTimer = () => {
    if (journalTimer !== null) clearTimer(journalTimer);
    journalTimer = null;
  };

  async function runSave(): Promise<void> {
    if (!dirty()) return;
    const rev = revision;
    let snap: T | null;
    try {
      snap = o.capture();
    } catch (error) {
      fail(error);
      return;
    }
    if (snap === null) {
      saved = Math.max(saved, rev);
      if (!dirty()) o.onStatus('idle');
      return;
    }
    if (o.isUnchanged?.(snap)) {
      saved = Math.max(saved, rev);
      attempts = 0;
      if (!dirty()) {
        cancelJournalTimer();
        o.clearJournal?.();
        o.onStatus(o.durable && !o.durable() ? 'memory' : 'saved');
      }
      return;
    }
    try {
      if (rev <= written) throw new Error('stale revision');
      await o.write(snap, rev);
      const stored = await o.readRevision(snap);
      if (typeof stored !== 'number' || stored < rev) throw new Error('save could not be verified');
    } catch (error) {
      fail(error);
      return;
    }
    written = rev;
    saved = Math.max(saved, rev);
    attempts = 0;
    if (dirty()) {
      // Something changed while writing: not saved yet. The debounce timer is already running.
      o.onStatus('saving');
    } else {
      cancelJournalTimer();
      o.clearJournal?.();
      o.onStatus(o.durable && !o.durable() ? 'memory' : 'saved');
    }
    o.onSuccess?.();
  }

  function fail(error: unknown): void {
    attempts += 1;
    o.onStatus('error');
    o.onFailure?.({ quota: isQuotaError(error), error, attempt: attempts });
    // The work stays dirty. A newer change has its own debounce timer; otherwise back off and retry.
    if (!disposed && timer === null) {
      timer = setTimer(() => {
        timer = null;
        void api.flush();
      }, retryDelay(attempts));
    }
  }

  const api: Autosave = {
    markDirty() {
      if (disposed) return;
      revision = Math.max(revision + 1, nowMs());
      o.onStatus('saving');
      cancelSaveTimer();
      timer = setTimer(() => {
        timer = null;
        void api.flush();
      }, delay);
      if (o.journal && journalTimer === null) {
        journalTimer = setTimer(() => {
          journalTimer = null;
          api.journalNow();
        }, JOURNAL_THROTTLE_MS);
      }
    },
    flush() {
      cancelSaveTimer();
      cancelJournalTimer();
      if (!dirty()) return chain;
      chain = chain.then(runSave);
      return chain;
    },
    journalNow() {
      if (!o.journal || !dirty()) return;
      try {
        const snap = o.capture();
        if (snap !== null) o.journal(snap, revision);
      } catch {
        /* the journal is best effort; the normal save still runs */
      }
    },
    discardPending() {
      cancelSaveTimer();
      cancelJournalTimer();
      saved = revision;
      attempts = 0;
      o.clearJournal?.();
    },
    hasPending: dirty,
    revision: () => revision,
    async dispose() {
      cancelJournalTimer();
      await api.flush();
      disposed = true;
      cancelSaveTimer();
    },
  };
  return api;
}

/**
 * Tells learner edits from the workspace being replaced by a loader. Store changes while `run` is in
 * flight, and for `quietMs` after it ends (loaders settle shortly after they resolve), are not edits.
 */
export function createReplaceGuard(nowMs: () => number, quietMs: number) {
  let busy = 0;
  let quietUntil = 0;
  return {
    async run<R>(fn: () => Promise<R>): Promise<R> {
      busy++;
      try {
        return await fn();
      } finally {
        busy--;
        quietUntil = nowMs() + quietMs;
      }
    },
    /** True while changes should be ignored. */
    active: () => busy > 0 || nowMs() < quietUntil,
  };
}
