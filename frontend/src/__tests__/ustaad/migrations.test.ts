import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import {
  LEGACY_PROGRESS_KEY,
  clearRecoveryState,
  getRecoveryState,
  loadProgress,
  migrateProgress,
} from '../../ustaad/services/storage/migrations';

const store = (raw: string | null) => ({ getItem: () => raw });
const NOW = new Date('2026-01-02T03:04:05.000Z');

describe('progress migrations', () => {
  beforeEach(() => clearRecoveryState());

  it('migrates legacy completed lessons and old unlocks, ignoring unlockAll', async () => {
    const repos = createMemoryRepos();
    const legacy = { completed: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`l${i + 1}`, 10])), unlockAll: true };
    const doc = await loadProgress(repos, { storage: store(JSON.stringify(legacy)), now: () => NOW });
    expect(doc.schema).toBe(2);
    expect(doc.events).toHaveLength(8);
    expect(doc.events.every((e) => e.k === 'lesson' && e.at === NOW.toISOString() && e.imported)).toBe(true);
    expect(doc.unlockedLevels).toEqual([1, 2]); // 80 points; not all levels
    expect(await repos.progress.get()).toEqual(doc);
    expect((await repos.progress.listBackupKeys()).length).toBe(1);
  });

  it('returns a default doc and writes nothing when no legacy data exists', async () => {
    const repos = createMemoryRepos();
    const doc = await loadProgress(repos, { storage: store(null) });
    expect(doc.unlockedLevels).toEqual([1]);
    expect(await repos.progress.get()).toBeNull();
    expect(getRecoveryState()).toBeNull();
  });

  it('corrupted JSON leaves data untouched and sets recovery state', async () => {
    const repos = createMemoryRepos();
    const doc = await loadProgress(repos, { storage: store('{not json') });
    expect(doc.events).toEqual([]);
    expect(await repos.progress.get()).toBeNull();
    expect(await repos.progress.listBackupKeys()).toEqual([]);
    expect(getRecoveryState()?.raw).toBe('{not json');
  });

  it('is idempotent on schema-2 data', async () => {
    const repos = createMemoryRepos();
    const first = await loadProgress(repos, { storage: store(JSON.stringify({ completed: { l1: 10 } })), now: () => NOW });
    expect(migrateProgress(first)).toEqual(first);
    const again = await loadProgress(repos, { storage: store(JSON.stringify({ completed: { l2: 10 } })) });
    expect(again).toEqual(first);
  });

  it('exposes the legacy key name', () => {
    expect(LEGACY_PROGRESS_KEY).toBe('ustaad-progress-v1');
  });
});
