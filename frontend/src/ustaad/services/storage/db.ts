// IndexedDB database `ustaad` (version 1) and repository bootstrap.
// idb-keyval's createStore() makes one database per store, so a single database with
// several object stores uses a custom UseStore function instead.
import { del, get, keys, set, values, type UseStore } from 'idb-keyval';
import { createMemoryRepos } from './memoryRepo';
import type { Repos, StorageMode } from './types';

export const DB_NAME = 'ustaad';
let databaseName = DB_NAME;
let owner: string | null = null;
export const storageOwner = (): string | null => owner;
/** Set before the first repository opens. Separate accounts never share a local database. */
export function selectStorageOwner(userId: string | null): void {
  if (dbPromise || reposPromise) throw new Error('Storage already opened');
  owner = userId;
  databaseName = userId ? `ustaad-account-${userId}` : DB_NAME;
}
export const DB_VERSION = 1;
export const STORE_NAMES = ['progress', 'lessonWorkspaces', 'projects', 'translations', 'backups'] as const;
export type StoreName = (typeof STORE_NAMES)[number];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(databaseName, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORE_NAMES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB open blocked'));
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;
const getDb = (): Promise<IDBDatabase> => (dbPromise ??= openDb());

export function storeFor(name: StoreName): UseStore {
  return (txMode, callback) =>
    getDb().then((db) => callback(db.transaction(name, txMode).objectStore(name)));
}

/** Typed thin wrapper over idb-keyval for one store. */
export interface KvStore<V> {
  get(key: string): Promise<V | undefined>;
  set(key: string, value: V): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
  values(): Promise<V[]>;
}

export function kv<V>(name: StoreName): KvStore<V> {
  const store = storeFor(name);
  return {
    get: (k) => get<V>(k, store),
    set: (k, v) => set(k, v, store),
    del: (k) => del(k, store),
    keys: async () => (await keys(store)).map(String),
    values: () => values<V>(store),
  };
}

/** True when IndexedDB exists and the database can be opened and written. */
export async function isIndexedDbUsable(): Promise<boolean> {
  try {
    if (typeof indexedDB === 'undefined' || !indexedDB) return false;
    await getDb();
    const probe = storeFor('backups');
    await set('__probe__', 1, probe);
    await del('__probe__', probe);
    return true;
  } catch {
    dbPromise = null;
    return false;
  }
}

let reposPromise: Promise<Repos> | null = null;
let currentMode: StorageMode = 'indexeddb';
const listeners = new Set<(m: StorageMode) => void>();

/** Current mode. Becomes 'memory' after initStorage() finds IndexedDB unusable (drives the warning banner). */
export const getStorageMode = (): StorageMode => currentMode;
export function onStorageModeChange(fn: (m: StorageMode) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Resolve the repositories once; falls back to memory repositories when IndexedDB is unavailable. */
export function initStorage(): Promise<Repos> {
  reposPromise ??= (async () => {
    if (await isIndexedDbUsable()) {
      const [p, pr, l, c] = await Promise.all([
        import('./progressRepo'),
        import('./projectRepo'),
        import('./lessonWorkspaceRepo'),
        import('./cacheRepo'),
      ]);
      return {
        mode: 'indexeddb',
        progress: p.createIdbProgressRepo(),
        projects: pr.createIdbProjectRepo(),
        lessonWorkspaces: l.createIdbLessonWorkspaceRepo(),
        cache: c.createIdbCacheRepo(),
      } satisfies Repos;
    }
    return createMemoryRepos();
  })().then((r) => {
    currentMode = r.mode;
    listeners.forEach((fn) => fn(r.mode));
    return r;
  });
  return reposPromise;
}

/** Test helper: forget the cached repositories. */
export function resetStorageForTests(): void {
  reposPromise = null;
  dbPromise = null;
  currentMode = 'indexeddb';
}
