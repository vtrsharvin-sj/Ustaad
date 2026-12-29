import type { LearningSnapshot } from './accountSync';
import type { ProgressEvent } from './storage/types';

/** Keep the original award while retaining actual study dates from both histories. */
export function combineEvent(first: ProgressEvent, other: ProgressEvent): ProgressEvent {
  if (first.k === 'lesson' && first.imported && other.k === 'lesson' && !other.imported) return other;
  if (first.k !== 'step' || other.k !== 'step') return first;
  const times = new Set([...(first.otherStudyTimes ?? []), other.at, ...(other.otherStudyTimes ?? [])]);
  times.delete(first.at);
  return times.size ? { ...first, otherStudyTimes: [...times].sort() } : first;
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)]));
  }
  return value;
}
export const sameData = (a: unknown, b: unknown): boolean => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

function fields<T extends object>(base: T, local: T, remote: T): T {
  const result = { ...remote };
  for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)] as (keyof T)[])) {
    if (!sameData(local[key], base[key])) result[key] = local[key];
  }
  return result;
}

/** Three-way merge. Deletions propagate when the other device has not edited the item. */
function records<T>(
  base: readonly T[], local: readonly T[], remote: readonly T[],
  id: (item: T) => string, newer: (a: T, b: T) => T,
): T[] {
  const b = new Map(base.map(v => [id(v), v]));
  const l = new Map(local.map(v => [id(v), v]));
  const r = new Map(remote.map(v => [id(v), v]));
  const result: T[] = [];
  for (const key of new Set([...r.keys(), ...l.keys(), ...b.keys()])) {
    const before = b.get(key), here = l.get(key), there = r.get(key);
    let value: T | undefined;
    if (sameData(here, before)) value = there;
    else if (sameData(there, before)) value = here;
    else if (here === undefined) value = there;
    else if (there === undefined) value = here;
    else value = newer(here, there);
    if (value !== undefined) result.push(value);
  }
  return result;
}

/** Merge changes made since the last successful upload on this device. */
export function mergeAccountChanges(base: LearningSnapshot, local: LearningSnapshot, remote: LearningSnapshot): LearningSnapshot {
  const progress = fields(base.progress, local.progress, remote.progress);
  progress.profile = fields(base.progress.profile, local.progress.profile, remote.progress.profile);
  progress.events = records(base.progress.events, local.progress.events, remote.progress.events,
    e => `${e.k}:${e.key}`, (a, b) => a.at < b.at ? combineEvent(a, b) : combineEvent(b, a));
  if (!sameData(local.progress.unlockedLevels, base.progress.unlockedLevels) &&
      !sameData(remote.progress.unlockedLevels, base.progress.unlockedLevels)) {
    progress.unlockedLevels = [...new Set([...local.progress.unlockedLevels, ...remote.progress.unlockedLevels])].sort((a, b) => a - b);
  }
  const prefs = fields(base.prefs, local.prefs, remote.prefs);
  prefs.narration = fields(base.prefs.narration, local.prefs.narration, remote.prefs.narration);
  return {
    progress, prefs,
    themeMode: fields(
      { themeMode: base.themeMode }, { themeMode: local.themeMode }, { themeMode: remote.themeMode },
    ).themeMode,
    projects: records(base.projects, local.projects, remote.projects, p => p.id, (a, b) => a.updatedAt >= b.updatedAt ? a : b)
      .sort((a, b) => a.id.localeCompare(b.id)),
    workspaces: records(base.workspaces, local.workspaces, remote.workspaces, w => w.lessonId, (a, b) => a.savedAt >= b.savedAt ? a : b)
      .sort((a, b) => a.lessonId.localeCompare(b.lessonId)),
  };
}
