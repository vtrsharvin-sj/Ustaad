import { getApiBase } from '../../lib/apiBase';
import { initStorage, kv } from './storage/db';
import { defaultProgressDoc } from './storage/migrations';
import { loadPrefs, savePrefs, sanitizePrefs, PREFS_KEY, type Prefs } from './storage/prefs';
import type { LessonWorkspaceDoc, ProgressDoc, ProjectDoc } from './storage/types';

export interface LearningSnapshot {
  progress: ProgressDoc;
  projects: ProjectDoc[];
  workspaces: LessonWorkspaceDoc[];
  prefs: Prefs;
}
type Token = () => Promise<string | null>;
interface Remote { revision: number; snapshot: LearningSnapshot | null; points: number }

async function request(token: Token, method: 'GET' | 'PUT', body?: unknown): Promise<Remote> {
  const session = await token();
  if (!session) throw new Error('Your session expired. Sign in again.');
  const response = await fetch(`${getApiBase()}/account`, {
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
    if (!events.has(key)) events.set(key, e);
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
  };
}

export async function localSnapshot(): Promise<LearningSnapshot> {
  const repos = await initStorage();
  return {
    progress: await repos.progress.get() ?? defaultProgressDoc(),
    projects: await repos.projects.list(),
    workspaces: await kv<LessonWorkspaceDoc>('lessonWorkspaces').values(),
    prefs: loadPrefs(),
  };
}

async function apply(snapshot: LearningSnapshot): Promise<void> {
  const repos = await initStorage();
  await repos.progress.put(snapshot.progress);
  for (const p of snapshot.projects) await repos.projects.put(p);
  for (const w of snapshot.workspaces) await repos.lessonWorkspaces.put(w);
  savePrefs(sanitizePrefs(snapshot.prefs));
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
export async function bootstrapAccount(token: Token): Promise<{ revision: number; fingerprint: string }> {
  const remote = await request(token, 'GET');
  const local = await localSnapshot();
  let result = remote.snapshot ? merge(remote.snapshot, local) : local;
  // Remember which guest items were imported, so another account on this device
  // does not inherit the same work and new guest work can still be transferred.
  const marker = 'ustaad-guest-import-v2';
  type Baseline = { events: string[]; projects: Record<string, string>; workspaces: Record<string, string> };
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
      progress: { ...guest.progress, events: guest.progress.events.filter(e => !seen.has(`${e.k}:${e.key}`)) },
      projects: guest.projects.filter(p => baseline.projects[p.id] !== p.updatedAt),
      workspaces: guest.workspaces.filter(w => baseline.workspaces[w.lessonId] !== w.savedAt),
    };
    result = merge(result, delta);
    if (!remote.snapshot && local.progress.events.length === 0 && baseline.events.length === 0) result.prefs = guest.prefs;
  }
  const saved = await request(token, 'PUT', { revision: remote.revision, snapshot: result });
  await apply(result);
  if (guest) {
    localStorage.setItem(marker, JSON.stringify({
      events: guest.progress.events.map(e => `${e.k}:${e.key}`),
      projects: Object.fromEntries(guest.projects.map(p => [p.id, p.updatedAt])),
      workspaces: Object.fromEntries(guest.workspaces.map(w => [w.lessonId, w.savedAt])),
    }));
  }
  return { revision: saved.revision, fingerprint: JSON.stringify(result) };
}

export async function pushAccount(token: Token, revision: number, snapshot: LearningSnapshot): Promise<number> {
  const saved = await request(token, 'PUT', { revision, snapshot });
  return saved.revision;
}

/** On a conflict, preserve both devices' progress and projects and let the caller reload the merged state. */
export async function reconcileAccount(token: Token): Promise<void> {
  const remote = await request(token, 'GET');
  const local = await localSnapshot();
  const combined = remote.snapshot ? merge(remote.snapshot, local) : local;
  await request(token, 'PUT', { revision: remote.revision, snapshot: combined });
  await apply(combined);
}
