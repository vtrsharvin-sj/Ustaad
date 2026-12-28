// Crash recovery (task 15.3). While a workspace has unsaved changes, a synchronous copy is kept in
// localStorage (IndexedDB cannot be written synchronously, and pagehide gives no time to wait for it).
// The copy is removed after a verified save. When a workspace opens and a copy exists that differs from what
// was saved, the learner is offered "Restore unsaved changes" / "Discard". Nothing is dropped silently:
// a copy is deleted without asking only when it is identical to the saved workspace.
import { useSyncExternalStore } from 'react';
import type { WorkspaceSnapshot } from './workspaceSnapshot';

export type RecoveryKind = 'project' | 'topic';

export interface RecoveryEntry {
  v: 1;
  kind: RecoveryKind;
  id: string;
  rev: number;
  at: string;
  contentVersion?: number;
  step?: number;
  snapshot: WorkspaceSnapshot;
}

export const RECOVERY_PREFIX = 'ustaad-recovery-v1:';
/** localStorage holds about 5M characters per origin; larger work relies on the normal save. */
export const MAX_RECOVERY_CHARS = 1_500_000;

export const recoveryKey = (kind: RecoveryKind, id: string): string => `${RECOVERY_PREFIX}${kind}:${id}`;

export interface RecoveryApi {
  read(kind: RecoveryKind, id: string): RecoveryEntry | null;
  /** False when the copy could not be written (storage full, too large, unavailable). */
  write(entry: RecoveryEntry): boolean;
  clear(kind: RecoveryKind, id: string): void;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseRecovery(raw: unknown, kind: RecoveryKind, id: string): RecoveryEntry | null {
  if (!isObj(raw) || raw.v !== 1 || raw.kind !== kind || raw.id !== id) return null;
  if (typeof raw.rev !== 'number' || typeof raw.at !== 'string') return null;
  const s = raw.snapshot;
  if (!isObj(s) || !isObj(s.files)) return null;
  if (!Array.isArray(s.components) || !Array.isArray(s.wires) || !Array.isArray(s.boards)) return null;
  return raw as unknown as RecoveryEntry;
}

export const localRecovery: RecoveryApi = {
  read(kind, id) {
    try {
      const s = localStorage.getItem(recoveryKey(kind, id));
      return s ? parseRecovery(JSON.parse(s), kind, id) : null;
    } catch {
      return null;
    }
  },
  write(entry) {
    try {
      const json = JSON.stringify(entry);
      if (json.length > MAX_RECOVERY_CHARS) return false;
      localStorage.setItem(recoveryKey(entry.kind, entry.id), json);
      return true;
    } catch {
      return false;
    }
  },
  clear(kind, id) {
    try {
      localStorage.removeItem(recoveryKey(kind, id));
    } catch {
      /* nothing to clear */
    }
  },
};

/** JSON with sorted keys, so two snapshots with the same content compare equal. */
export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (isObj(v)) {
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

export const sameWorkspace = (a: WorkspaceSnapshot, b: WorkspaceSnapshot): boolean =>
  stableStringify({ ...a, activeGroupId: a.activeGroupId ?? '', activeBoardId: a.activeBoardId ?? null }) ===
  stableStringify({ ...b, activeGroupId: b.activeGroupId ?? '', activeBoardId: b.activeBoardId ?? null });

// ---- The pending offer (what the banner shows) ----

export interface RecoveryOffer {
  kind: RecoveryKind;
  id: string;
  /** When the unsaved copy was made. */
  at: string;
  restore(): void;
  discard(): void;
}

let offer: RecoveryOffer | null = null;
const listeners = new Set<() => void>();

export const recoveryOffer = {
  get: (): RecoveryOffer | null => offer,
  set(next: RecoveryOffer | null): void {
    if (offer === next) return;
    offer = next;
    listeners.forEach((l) => l());
  },
  /** Clears the offer only when it is still the one for this workspace. */
  clearFor(kind: RecoveryKind, id: string): void {
    if (offer && offer.kind === kind && offer.id === id) recoveryOffer.set(null);
  },
  /** While an offer is open, autosave must not overwrite or delete the copy being offered. */
  isPending: (kind: RecoveryKind, id: string): boolean => !!offer && offer.kind === kind && offer.id === id,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

export function useRecoveryOffer(kind: RecoveryKind, id: string): RecoveryOffer | null {
  const o = useSyncExternalStore(recoveryOffer.subscribe, recoveryOffer.get, () => null);
  return o && o.kind === kind && o.id === id ? o : null;
}

/**
 * Compare a stored copy with what was just opened. Identical: delete it. Different: offer it.
 * `apply` puts the copy on the canvas; `afterRestore` lets the caller save it.
 */
export function presentRecovery(opts: {
  api: RecoveryApi;
  kind: RecoveryKind;
  id: string;
  opened: WorkspaceSnapshot;
  apply(entry: RecoveryEntry): void;
  afterRestore(entry: RecoveryEntry): void;
}): void {
  const { api, kind, id } = opts;
  const entry = api.read(kind, id);
  if (!entry) {
    recoveryOffer.clearFor(kind, id);
    return;
  }
  if (sameWorkspace(entry.snapshot, opts.opened)) {
    api.clear(kind, id);
    recoveryOffer.clearFor(kind, id);
    return;
  }
  recoveryOffer.set({
    kind,
    id,
    at: entry.at,
    restore() {
      recoveryOffer.clearFor(kind, id);
      opts.apply(entry);
      opts.afterRestore(entry);
    },
    discard() {
      recoveryOffer.clearFor(kind, id);
      api.clear(kind, id);
    },
  });
}
