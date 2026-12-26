import { kv } from './db';
import type { ProgressDoc, ProgressRepo } from './types';

const KEY = 'me';

export function createIdbProgressRepo(): ProgressRepo {
  const progress = kv<ProgressDoc>('progress');
  const backups = kv<unknown>('backups');
  return {
    async get() {
      return (await progress.get(KEY)) ?? null;
    },
    put: (doc) => progress.set(KEY, doc),
    putBackup: (key, raw) => backups.set(key, raw),
    listBackupKeys: () => backups.keys(),
    getBackup: (key) => backups.get(key),
  };
}
