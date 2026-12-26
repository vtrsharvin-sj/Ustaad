// In-memory repositories: used by tests and as the fallback when IndexedDB is unavailable.
import type {
  CacheRepo,
  LessonWorkspaceDoc,
  LessonWorkspaceRepo,
  ProgressDoc,
  ProgressRepo,
  ProjectDoc,
  ProjectRepo,
  Repos,
  TranslationEntry,
} from './types';

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

export function createMemoryProgressRepo(): ProgressRepo {
  let doc: ProgressDoc | null = null;
  const backups = new Map<string, unknown>();
  return {
    async get() {
      return doc ? clone(doc) : null;
    },
    async put(d) {
      doc = clone(d);
    },
    async putBackup(key, raw) {
      backups.set(key, clone(raw));
    },
    async listBackupKeys() {
      return [...backups.keys()];
    },
    async getBackup(key) {
      return clone(backups.get(key));
    },
  };
}

export function createMemoryProjectRepo(): ProjectRepo {
  const m = new Map<string, ProjectDoc>();
  return {
    async list() {
      return [...m.values()].map(clone);
    },
    async get(id) {
      return clone(m.get(id));
    },
    async put(d) {
      m.set(d.id, clone(d));
    },
    async delete(id) {
      m.delete(id);
    },
  };
}

export function createMemoryLessonWorkspaceRepo(): LessonWorkspaceRepo {
  const m = new Map<string, LessonWorkspaceDoc>();
  return {
    async get(id) {
      return clone(m.get(id));
    },
    async put(d) {
      m.set(d.lessonId, clone(d));
    },
    async delete(id) {
      m.delete(id);
    },
  };
}

export function createMemoryCacheRepo(): CacheRepo {
  const m = new Map<string, TranslationEntry>();
  return {
    async get(key) {
      return clone(m.get(key));
    },
    async put(key, text) {
      m.set(key, { text, savedAt: new Date().toISOString() });
    },
    async delete(key) {
      m.delete(key);
    },
  };
}

export function createMemoryRepos(): Repos {
  return {
    mode: 'memory',
    progress: createMemoryProgressRepo(),
    projects: createMemoryProjectRepo(),
    lessonWorkspaces: createMemoryLessonWorkspaceRepo(),
    cache: createMemoryCacheRepo(),
  };
}
