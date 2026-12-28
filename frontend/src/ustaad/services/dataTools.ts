// Settings > Data: files, storage information and erase. Everything stays on this device.
import { LESSONS } from '../lessons';
import { kv, initStorage } from './storage/db';
import { defaultProgressDoc, LEGACY_PROGRESS_KEY } from './storage/migrations';
import { PREFS_KEY } from './storage/prefs';
import type { ProgressDoc, Repos, StorageMode } from './storage/types';
import { progressStore } from './progressStore';
import { restoreBackupData, type BackupFile } from './backupFile';

/** Save text as a file through a temporary link. Returns false when the browser blocks it. */
export function downloadTextFile(filename: string, text: string, mime = 'application/json'): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

/** File.text() where it exists, otherwise FileReader (older engines and jsdom). */
function textOf(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

/** Read a chosen file as text. Rejects files over `maxBytes` before reading them. */
export async function readFileText(file: File, maxBytes: number): Promise<{ ok: true; text: string } | { ok: false; tooLarge: boolean }> {
  if (file.size > maxBytes) return { ok: false, tooLarge: true };
  try {
    return { ok: true, text: await textOf(file) };
  } catch {
    return { ok: false, tooLarge: false };
  }
}

const stamp = (): string => new Date().toISOString();

/** Replace progress with an imported document. The current document is copied to `backups` first. */
export async function applyProgressImport(incoming: ProgressDoc): Promise<void> {
  const repos = await initStorage();
  await progressStore.init();
  await repos.progress.putBackup(`import-${stamp()}`, progressStore.getSnapshot().doc);
  await progressStore.replaceDoc(incoming);
}

/** Restore a backup bundle: copy the current data aside, replace progress, add or overwrite projects and workspaces. */
export async function applyBackupRestore(file: BackupFile, buildCurrent: (repos: Repos) => Promise<unknown>): Promise<void> {
  const repos = await initStorage();
  await progressStore.init();
  await repos.progress.putBackup(`restore-${stamp()}`, await buildCurrent(repos));
  await restoreBackupData(repos, file);
  await progressStore.replaceDoc(file.progress);
}

export interface StorageInfo {
  mode: StorageMode;
  /** Bytes used by this site, or null when the browser does not report it. */
  usage: number | null;
  quota: number | null;
  persisted: boolean | null;
}

export async function getStorageInfo(): Promise<StorageInfo> {
  const repos = await initStorage();
  let usage: number | null = null;
  let quota: number | null = null;
  let persisted: boolean | null = null;
  try {
    const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (s?.estimate) {
      const e = await s.estimate();
      usage = typeof e.usage === 'number' ? e.usage : null;
      quota = typeof e.quota === 'number' ? e.quota : null;
    }
    if (s?.persisted) persisted = await s.persisted();
  } catch {
    /* not reported */
  }
  return { mode: repos.mode, usage, quota, persisted };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** The word the learner types to confirm erasing. Latin letters in every language so any keyboard can type it. */
export const ERASE_WORD = 'ERASE';

/**
 * Remove every Ustaad record on this device: progress (reset to an empty document), projects, topic
 * workspaces, translation cache, backups and preferences. Velxio's own settings are not touched.
 */
export async function eraseAllData(): Promise<void> {
  const repos = await initStorage();
  await progressStore.init();
  for (const p of await repos.projects.list()) await repos.projects.delete(p.id);
  for (const l of LESSONS) await repos.lessonWorkspaces.delete(l.id);
  await progressStore.replaceDoc(defaultProgressDoc());
  if (repos.mode === 'indexeddb') {
    for (const name of ['translations', 'backups'] as const) {
      const s = kv<unknown>(name);
      for (const k of await s.keys()) await s.del(k);
    }
  }
  try {
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(LEGACY_PROGRESS_KEY);
  } catch {
    /* storage unavailable */
  }
}
