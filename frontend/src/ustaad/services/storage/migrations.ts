// Versioned progress migrations (design: Data Models > Migrations).
// Version 0 = legacy localStorage `ustaad-progress-v1` ({ completed, unlockAll }).
// Version 1 = intermediate { version: 1, events, unlockedLevels }.
// Version 2 = current ProgressDoc.
import type { ProgressDoc, ProgressEvent, Repos } from './types';

export const LEGACY_PROGRESS_KEY = 'ustaad-progress-v1';

/** Old unlock rule: level N was unlocked when points >= threshold. */
const OLD_LEVEL_THRESHOLDS: Record<number, number> = { 1: 0, 2: 70, 3: 140, 4: 210, 5: 280 };

export interface LegacyProgressV1 {
  completed: Record<string, number>;
  unlockAll?: boolean;
}

interface IntermediateV1 {
  version: 1;
  events: ProgressEvent[];
  unlockedLevels: number[];
}

export interface Migration {
  from: number;
  to: number;
  up: (input: unknown, ctx: { now: string }) => unknown;
}

export const migrations: Migration[] = [
  {
    from: 0,
    to: 1,
    up(input, ctx) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new Error('Legacy progress is not an object');
      }
      const completed = (input as LegacyProgressV1).completed;
      if (!completed || typeof completed !== 'object' || Array.isArray(completed)) {
        throw new Error('Legacy progress has no "completed" map');
      }
      const events: ProgressEvent[] = [];
      let points = 0;
      for (const [id, pts] of Object.entries(completed)) {
        if (typeof pts !== 'number' || !Number.isFinite(pts)) continue;
        points += pts;
        events.push({ k: 'lesson', key: id, at: ctx.now, imported: true });
      }
      // unlockAll is a teacher/demo flag, not progress: it is deliberately ignored.
      const unlockedLevels = Object.entries(OLD_LEVEL_THRESHOLDS)
        .filter(([, min]) => points >= min)
        .map(([lvl]) => Number(lvl))
        .sort((a, b) => a - b);
      return { version: 1, events, unlockedLevels } satisfies IntermediateV1;
    },
  },
  {
    from: 1,
    to: 2,
    up(input) {
      const v1 = input as IntermediateV1;
      const levels = new Set<number>([1, ...(v1.unlockedLevels ?? [])]);
      const doc: ProgressDoc = {
        schema: 2,
        events: v1.events ?? [],
        unlockedLevels: [...levels].sort((a, b) => a - b),
        profile: { experience: 'beginner', preference: 'hands-on' },
        weeklyGoal: 3,
      };
      return doc;
    },
  },
];

export const CURRENT_SCHEMA = 2;

/** Run the chain from `from` up to schema 2. Throws on failure; pure otherwise. */
export function runMigrations(input: unknown, from: number, now: string): ProgressDoc {
  let version = from;
  let data = input;
  while (version < CURRENT_SCHEMA) {
    const step = migrations.find((m) => m.from === version);
    if (!step) throw new Error(`No migration from version ${version}`);
    data = step.up(data, { now });
    version = step.to;
  }
  return data as ProgressDoc;
}

export function isProgressDocV2(v: unknown): v is ProgressDoc {
  return !!v && typeof v === 'object' && (v as { schema?: unknown }).schema === 2;
}

/**
 * True when a schema-2 document has the shape the rest of the app relies on (events, unlocked modules,
 * profile and goal). A document that fails this is treated as damaged: it is left untouched in storage and
 * the learner is offered the raw data (requirement 18.5).
 */
export function hasValidProgressShape(v: unknown): boolean {
  if (!isProgressDocV2(v)) return false;
  const d = v as unknown as Record<string, unknown>;
  const ev = d.events;
  if (!Array.isArray(ev)) return false;
  for (const e of ev) {
    if (!e || typeof e !== 'object') return false;
    const x = e as Record<string, unknown>;
    if ((x.k !== 'step' && x.k !== 'quiz' && x.k !== 'lesson') || typeof x.key !== 'string' || typeof x.at !== 'string') return false;
  }
  if (!Array.isArray(d.unlockedLevels) || d.unlockedLevels.some((n) => typeof n !== 'number')) return false;
  const p = d.profile;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
  return typeof d.weeklyGoal === 'number' && Number.isFinite(d.weeklyGoal);
}
/** Migrate a legacy v1 object. Idempotent on schema-2 documents (returned unchanged). */
export function migrateProgress(input: unknown, now: string = new Date().toISOString()): ProgressDoc {
  if (isProgressDocV2(input)) return input;
  return runMigrations(input, 0, now);
}

export function defaultProgressDoc(): ProgressDoc {
  return {
    schema: 2,
    events: [],
    unlockedLevels: [1],
    profile: { experience: 'beginner', preference: 'hands-on' },
    weeklyGoal: 3,
  };
}

// ---- Recovery state (for the Settings recovery panel) ----

export interface RecoveryState {
  error: string;
  /** Raw source that failed to migrate (string from localStorage), for "Download raw data". */
  raw: string | null;
  at: string;
}

let recovery: RecoveryState | null = null;
const listeners = new Set<() => void>();

export function getRecoveryState(): RecoveryState | null {
  return recovery;
}

export function subscribeRecovery(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function setRecovery(r: RecoveryState | null): void {
  recovery = r;
  listeners.forEach((l) => l());
}

export function clearRecoveryState(): void {
  setRecovery(null);
}

type StorageLike = Pick<Storage, 'getItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export interface LoadProgressOptions {
  storage?: StorageLike | null;
  now?: () => Date;
}

/**
 * Load the progress document, migrating from the legacy localStorage key when no
 * schema-2 document is stored. Nothing is written unless the migration succeeds;
 * the legacy key is never deleted. On failure the recovery state is set and an
 * in-memory default document is returned (not persisted).
 */
export async function loadProgress(repos: Repos, opts: LoadProgressOptions = {}): Promise<ProgressDoc> {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage;
  const nowIso = (opts.now ? opts.now() : new Date()).toISOString();
  let raw: string | null = null;
  try {
    const stored = await repos.progress.get();
    if (stored) {
      if (hasValidProgressShape(stored)) return stored;
      // Unknown or damaged shape in the store: do not touch it, and keep it for "Download raw data".
      try {
        raw = JSON.stringify(stored);
      } catch {
        raw = null;
      }
      throw new Error(isProgressDocV2(stored) ? 'Stored progress is damaged' : 'Stored progress has an unsupported schema');
    }
    raw = storage ? storage.getItem(LEGACY_PROGRESS_KEY) : null;
    if (raw === null) return defaultProgressDoc();
    const parsed: unknown = JSON.parse(raw);
    const doc = runMigrations(parsed, 0, nowIso);
    await repos.progress.putBackup(`v0-${nowIso}`, raw);
    await repos.progress.put(doc);
    setRecovery(null);
    return doc;
  } catch (e) {
    setRecovery({ error: e instanceof Error ? e.message : String(e), raw, at: nowIso });
    return defaultProgressDoc();
  }
}
