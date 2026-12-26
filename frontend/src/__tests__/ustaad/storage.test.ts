// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import { initStorage, getStorageMode, resetStorageForTests } from '../../ustaad/services/storage/db';
import {
  DEFAULT_PREFS,
  PREFS_KEY,
  loadPrefs,
  sanitizePrefs,
  savePrefs,
  updatePrefs,
} from '../../ustaad/services/storage/prefs';
import { translationKey, type ProgressDoc, type ProjectDoc } from '../../ustaad/services/storage/types';

const progress: ProgressDoc = {
  schema: 2,
  events: [{ k: 'lesson', key: 'l1', at: '2025-01-01T00:00:00.000Z' }],
  unlockedLevels: [1],
  profile: { experience: 'beginner', preference: 'text' },
  weeklyGoal: 3,
};
const project = (id: string): ProjectDoc => ({
  id, name: id, board: 'arduino-uno', createdAt: 'a', updatedAt: 'b', payload: { wires: [] },
});

describe('memory repositories', () => {
  it('progress: null when empty, round trips, isolates copies, stores backups', async () => {
    const r = createMemoryRepos();
    expect(await r.progress.get()).toBeNull();
    await r.progress.put(progress);
    const got = await r.progress.get();
    expect(got).toEqual(progress);
    got!.events.length = 0;
    expect((await r.progress.get())!.events).toHaveLength(1);
    await r.progress.putBackup('v1-1', { completed: { l1: 10 } });
    expect(await r.progress.listBackupKeys()).toEqual(['v1-1']);
    expect(await r.progress.getBackup('v1-1')).toEqual({ completed: { l1: 10 } });
  });

  it('projects: put/get/list/delete', async () => {
    const r = createMemoryRepos();
    await r.projects.put(project('a'));
    await r.projects.put(project('b'));
    expect((await r.projects.list()).map((p) => p.id).sort()).toEqual(['a', 'b']);
    await r.projects.delete('a');
    expect(await r.projects.get('a')).toBeUndefined();
  });

  it('lesson workspaces and cache', async () => {
    const r = createMemoryRepos();
    const ws = { lessonId: 'l2', contentVersion: 1, step: 2, files: [], components: [], wires: [], boards: [], savedAt: 'x' };
    await r.lessonWorkspaces.put(ws);
    expect(await r.lessonWorkspaces.get('l2')).toEqual(ws);
    const k = translationKey('l1', 0, 'content', 'ta-IN', 1);
    await r.cache.put(k, 'வணக்கம்');
    expect((await r.cache.get(k))?.text).toBe('வணக்கம்');
    expect(await r.cache.get(translationKey('l1', 0, 'content', 'ta-IN', 2))).toBeUndefined();
  });

  it('property: project repo matches a Map model', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.tuple(fc.boolean(), fc.constantFrom('a', 'b', 'c', 'd')), { maxLength: 30 }),
        async (ops) => {
          const r = createMemoryRepos();
          const model = new Map<string, ProjectDoc>();
          for (const [isPut, id] of ops) {
            if (isPut) { await r.projects.put(project(id)); model.set(id, project(id)); }
            else { await r.projects.delete(id); model.delete(id); }
          }
          const got = (await r.projects.list()).map((p) => p.id).sort();
          expect(got).toEqual([...model.keys()].sort());
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('fallback', () => {
  it('uses memory mode when IndexedDB is unavailable', async () => {
    resetStorageForTests();
    expect(typeof indexedDB).toBe('undefined');
    const repos = await initStorage();
    expect(repos.mode).toBe('memory');
    expect(getStorageMode()).toBe('memory');
    await repos.projects.put(project('x'));
    expect(await repos.projects.get('x')).toBeDefined();
  });
});

describe('prefs', () => {
  beforeEach(() => localStorage.clear());

  it('returns defaults when empty or corrupt', () => {
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
    localStorage.setItem(PREFS_KEY, '{not json');
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
  });

  it('round trips and updates only ustaad-prefs-v1', () => {
    const p = updatePrefs({ lang: 'ta-IN', lastLesson: { id: 'l2', step: 3 } });
    expect(loadPrefs()).toEqual(p);
    expect(loadPrefs().lastLesson).toEqual({ id: 'l2', step: 3 });
    expect(localStorage.length).toBe(1);
  });

  it('drops invalid fields individually', () => {
    const p = sanitizePrefs({ lang: 'fr', theme: 'light', narration: { auto: 'x', speed: -1 }, lastLesson: { id: 'l1', step: -2 } });
    expect(p.lang).toBe('en-IN');
    expect(p.theme).toBe('light');
    expect(p.narration).toEqual(DEFAULT_PREFS.narration);
    expect(p.lastLesson).toBeNull();
  });

  it('property: sanitize never throws and is idempotent', () => {
    fc.assert(
      fc.property(fc.anything(), (x) => {
        const once = sanitizePrefs(x);
        expect(sanitizePrefs(once)).toEqual(once);
      }),
      { numRuns: 100 },
    );
    expect(savePrefs(DEFAULT_PREFS)).toBe(true);
  });
});
