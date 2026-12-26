import { kv } from './db';
import type { CacheRepo, TranslationEntry } from './types';

export function createIdbCacheRepo(): CacheRepo {
  const s = kv<TranslationEntry>('translations');
  return {
    get: (key) => s.get(key),
    put: (key, text) => s.set(key, { text, savedAt: new Date().toISOString() }),
    delete: (key) => s.del(key),
  };
}
