import { getApiBase } from '../../lib/apiBase';
import { initStorage, kv } from './storage/db';
import { defaultProgressDoc } from './storage/migrations';
import { loadPrefs, savePrefs, sanitizePrefs, PREFS_KEY, type Prefs } from './storage/prefs';
import type { LessonWorkspaceDoc, ProgressDoc, ProjectDoc } from './storage/types';
import { combineEvent, mergeAccountChanges, sameData } from './accountMerge';
import { progressStore } from './progressStore';
import { projectsStore } from './projectsStore';
import { getMode, setThemeMode, type ThemeMode } from '../../lib/theme';
import { applyDocumentLang, toLng, ustaadI18n } from '../i18n/instance';

export interface LearningSnapshot {
  progress: ProgressDoc;
  projects: ProjectDoc[];
  workspaces: LessonWorkspaceDoc[];
  prefs: Prefs;
  themeMode?: ThemeMode;
}
type Token = () => Promise<string | null>;
const revisions = new WeakMap<LearningSnapshot, number>();
interface Remote { unchanged?: boolean; revision: number; snapshot: LearningSnapshot | null; points: number }

async function request(token: Token, method: 'GET' | 'PUT', body?: unknown, known?: number): Promise<Remote> {
  const session = await token();
  if (!session) throw new Error('Your session expired. Sign in again.');
  const response = await fetch(`${getApiBase()}/account` + (known === undefined ? '' : '?known=' + known), {
    method, headers: { Authorization: `Bearer ${session}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 409) throw new Error('conflict');
  if (!response.ok) throw new Error(`Account sync failed (${response.status}).`);
  return response.json() as Promise<Remote>;
}

function merge(a: LearningSnapshot, b: LearningSnapshot): LearningSnapshot {
  const events = new Map(a.progress.events.map(e => [`${e.k}:${e.key}`, e]));
  for (const e of b.progress.events) {
    const key = `${e.k}:${e.key}`;
    const original = events.get(key);
    events.set(key, original ? combineEvent(original, e) : e);
  }
  const projects = new Map(a.projects.map(p => [p.id, p]));
  for (const p of b.projects) {
    const old = projects.get(p.id);
    if (!old || p.updatedAt > old.updatedAt) projects.set(p.id, p);
  }
  const workspaces = new Map(a.workspaces.map(w => [w.lessonId, w]));
  for (const w of b.workspaces) {
    const old = workspaces.get(w.lessonId);
    if (!old || w.savedAt > old.savedAt) workspaces.set(w.lessonId, w);
  }
  return {
    progress: { ...a.progress, events: [...events.values()], unlockedLevels: [...new Set([...a.progress.unlockedLevels, ...b.progress.unlockedLevels])].sort() },
    projects: [...projects.values()], workspaces: [...workspaces.values()], prefs: a.prefs,
    themeMode: a.themeMode ?? b.themeMode,
  };
}

export async function localSnapshot(): Promise<LearningSnapshot> {
  const repos = await initStorage();
  return {
    progress: await repos.progress.get() ?? defaultProgressDoc(),
    projects: (await repos.projects.list()).sort((a, b) => a.id.localeCompare(b.id)),
    workspaces: (await kv<LessonWorkspaceDoc>('lessonWorkspaces').values()).sort((a, b) => a.lessonId.localeCompare(b.lessonId)),
    prefs: loadPrefs(),
    themeMode: getMode(),
  };
}

async function apply(snapshot: LearningSnapshot, live = false): Promise<void> {
  const repos = await initStorage();
  if (live) await progressStore.replaceDoc(snapshot.progress);
  else await repos.progress.put(snapshot.progress);
  const projects = new Set(snapshot.projects.map(p => p.id));
  const workspaces = new Set(snapshot.workspaces.map(w => w.lessonId));
  for (const p of await repos.projects.list()) if (!projects.has(p.id)) await repos.projects.delete(p.id);
  for (const w of await kv<LessonWorkspaceDoc>('lessonWorkspaces').values()) {
    if (!workspaces.has(w.lessonId)) await repos.lessonWorkspaces.delete(w.lessonId);
  }
  for (const p of snapshot.projects) await repos.projects.put(p);
  for (const w of snapshot.workspaces) await repos.lessonWorkspaces.put(w);
  savePrefs(sanitizePrefs(snapshot.prefs));
  if (snapshot.themeMode && getMode() !== snapshot.themeMode) setThemeMode(snapshot.themeMode);
  const lng = toLng(snapshot.prefs.lang);
  if (ustaadI18n.language !== lng) {
    await ustaadI18n.changeLanguage(lng);
    applyDocumentLang(lng);
  }
  if (live) await projectsStore.load();
}

/** Read the original guest database without opening it as the current account. */
async function guestSnapshot(): Promise<LearningSnapshot | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await new Promise<IDBDatabase | null>((resolve) => {
    const req = indexedDB.open('ustaad');
    req.onupgradeneeded = () => req.transaction?.abort();
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
    req.onsuccess = () => resolve(req.result);
  });
  if (!db) return null;
  try {
    const read = <T,>(store: string, key?: string): Promise<T | undefined> => new Promise((resolve, reject) => {
      if (!db.objectStoreNames.contains(store)) { resolve(undefined); return; }
      const s = db.transaction(store).objectStore(store);
      const req = key === undefined ? s.getAll() : s.get(key);
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
    const [progress, projects, workspaces] = await Promise.all([
      read<ProgressDoc>('progress', 'me'), read<ProjectDoc[]>('projects'), read<LessonWorkspaceDoc[]>('lessonWorkspaces'),
    ]);
    let prefs: Prefs;
    try { prefs = sanitizePrefs(JSON.parse(localStorage.getItem(PREFS_KEY) || 'null')); }
    catch { prefs = sanitizePrefs(null); }
    return { progress: progress ?? defaultProgressDoc(), projects: projects ?? [], workspaces: workspaces ?? [], prefs };
  } finally { db.close(); }
}

/** Called before the app mounts, so its stores see the merged account database. */
export async function bootstrapAccount(token: Token, retries = 2): Promise<{ revision: number; snapshot: LearningSnapshot }> {
  const remote = await request(token, 'GET');
  const local = await localSnapshot();
  const baselines = kv<LearningSnapshot>('backups');
  const base = await baselines.get('account-sync-base');
  let result = remote.snapshot
    ? base ? mergeAccountChanges(base, local, remote.snapshot) : merge(remote.snapshot, local)
    : local;
  // Remember which guest items were imported, so another account on this device
  // does not inherit the same work and new guest work can still be transferred.
  const marker = 'ustaad-guest-import-v2';
  type Baseline = {
    events: string[];
    levels?: number[];
    onboardedAt?: string;
    projects: Record<string, string>;
    workspaces: Record<string, string>;
  };
  let baseline: Baseline = { events: [], projects: {}, workspaces: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(marker) || 'null') as Baseline | null;
    if (raw && Array.isArray(raw.events) && raw.projects && raw.workspaces) baseline = raw;
  } catch { /* No usable import marker. */ }
  const guest = await guestSnapshot();
  if (guest) {
    const seen = new Set(baseline.events);
    const delta = {
      ...guest,
      progress: {
        ...guest.progress,
        events: guest.progress.events.filter(e => !seen.has(`${e.k}:${e.key}`)),
        unlockedLevels: guest.progress.unlockedLevels.filter(level =>
          baseline.levels ? !baseline.levels.includes(level) : !seen.size),
      },
      projects: guest.projects.filter(p => baseline.projects[p.id] !== p.updatedAt),
      workspaces: guest.workspaces.filter(w => baseline.workspaces[w.lessonId] !== w.savedAt),
    };
    const fresh = !result.progress.onboardedAt && !result.progress.events.length &&
      !result.projects.length && !result.workspaces.length && !seen.size &&
      !Object.keys(baseline.projects).length && !Object.keys(baseline.workspaces).length &&
      (!baseline.onboardedAt || baseline.onboardedAt !== guest.progress.onboardedAt);
    result = merge(result, delta);
    if (fresh) {
      result.prefs = guest.prefs;
      result.progress = { ...result.progress, profile: guest.progress.profile, weeklyGoal: guest.progress.weeklyGoal, onboardedAt: guest.progress.onboardedAt };
    } else if (guest.progress.onboardedAt && delta.progress.events.length) {
      result.progress.onboardedAt ??= guest.progress.onboardedAt;
    }
    // Resume the transferred workspace if it is the newest edit for that topic.
    const last = guest.prefs.lastLesson;
    const resumed = last && delta.workspaces.find(w => w.lessonId === last.id);
    if (resumed && result.workspaces.includes(resumed)) {
      result.prefs = { ...result.prefs, lastLesson: last };
    }
  }
  let saved = remote;
  try {
    if (!sameData(result, remote.snapshot)) {
      saved = await request(token, 'PUT', { revision: remote.revision, snapshot: result });
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'conflict' && retries > 0) return bootstrapAccount(token, retries - 1);
    throw error;
  }
  await apply(result);
  if (guest) {
    localStorage.setItem(marker, JSON.stringify({
      events: guest.progress.events.map(e => `${e.k}:${e.key}`),
      levels: guest.progress.unlockedLevels,
      onboardedAt: guest.progress.onboardedAt,
      projects: Object.fromEntries(guest.projects.map(p => [p.id, p.updatedAt])),
      workspaces: Object.fromEntries(guest.workspaces.map(w => [w.lessonId, w.savedAt])),
    }));
  }
  await baselines.set('account-sync-base', result);
  revisions.set(result, saved.revision);
  return { revision: saved.revision, snapshot: result };
}

export async function pushAccount(token: Token, revision: number, snapshot: LearningSnapshot): Promise<number> {
  const saved = await request(token, 'PUT', { revision, snapshot });
  return saved.revision;
}

/** Pull changes from other devices and upload this device's changes using the server revision. */
export async function syncAccount(token: Token, base: LearningSnapshot): Promise<LearningSnapshot> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const remote = await request(token, 'GET', undefined, revisions.get(base));
    if (remote.unchanged) remote.snapshot = base;
    let revision = remote.revision;
    const local = await localSnapshot();
    const merged = remote.snapshot ? mergeAccountChanges(base, local, remote.snapshot) : local;
    try {
      if (!sameData(merged, remote.snapshot)) {
        revision = await pushAccount(token, remote.revision, merged);
      }
    } catch (e) {
      if (e instanceof Error && e.message === 'conflict') continue;
      throw e;
    }
    // Preserve edits made while the network request was in progress.
    const current = await localSnapshot();
    const rebased = mergeAccountChanges(local, current, merged);
    if (!sameData(current, rebased)) await apply(rebased, true);
    if (!sameData(base, merged)) await kv<LearningSnapshot>('backups').set('account-sync-base', merged);
    revisions.set(merged, revision);
    return merged;
  }
  throw new Error('conflict');
}

/** On a conflict, preserve both devices' progress and projects and let the caller reload the merged state. */
export async function reconcileAccount(token: Token): Promise<void> {
  const remote = await request(token, 'GET');
  const local = await localSnapshot();
  const combined = remote.snapshot ? merge(remote.snapshot, local) : local;
  await request(token, 'PUT', { revision: remote.revision, snapshot: combined });
  await apply(combined);
}
