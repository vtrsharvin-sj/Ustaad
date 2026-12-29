// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LESSONS } from '../../ustaad/lessons';
import { createProgressStore, type Award } from '../../ustaad/services/progressStore';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import { clearRecoveryState, getRecoveryState, LEGACY_PROGRESS_KEY } from '../../ustaad/services/storage/migrations';
import { xp } from '../../ustaad/core/progression';
import type { Repos } from '../../ustaad/services/storage/types';

const NOW = new Date('2026-03-04T10:00:00.000Z');
const noLegacy = { getItem: () => null };
const mk = (repos: Repos, legacy: { getItem: (k: string) => string | null } = noLegacy) =>
  createProgressStore({
    getRepos: async () => repos,
    lessons: LESSONS,
    now: () => NOW,
    loadOptions: { storage: legacy, now: () => NOW },
  });

describe('progressStore', () => {
  beforeEach(() => clearRecoveryState());

  it('stamps events, awards XP and survives a reload (new store, same repos)', async () => {
    const repos = createMemoryRepos();
    const a = mk(repos);
    const award = await a.recordEvents([
      { k: 'step', key: 'l1#0', assisted: false },
      { k: 'step', key: 'l1#1', assisted: true },
      { k: 'quiz', key: 'l1#3' },
      { k: 'lesson', key: 'l1' },
    ]);
    expect(award.xp).toBe(5 + 2 + 10 + 20);
    expect(award.lessonsCompleted).toEqual(['l1']);
    const snap = a.getSnapshot();
    expect(snap.loading).toBe(false);
    expect(snap.doc.events.every((e) => e.at === NOW.toISOString())).toBe(true);
    await a.flush();

    const b = mk(repos); // "reload"
    expect(b.getSnapshot().loading).toBe(true);
    await b.init();
    expect(b.getSnapshot().loading).toBe(false);
    expect(b.getSnapshot().doc).toEqual(snap.doc);
    expect(xp(b.getSnapshot().doc)).toBe(37);
  });

  it('awards once when the same events are recorded twice, and does not notify again', async () => {
    const s = mk(createMemoryRepos());
    const seen: Award[] = [];
    s.onAward((x) => seen.push(x));
    const ev = [{ k: 'step', key: 'l2#0', assisted: false }, { k: 'lesson', key: 'l2' }] as const;
    const first = await s.recordEvents(ev);
    const docAfterFirst = s.getSnapshot().doc;
    const second = await s.recordEvents(ev);
    expect(first.xp).toBe(25);
    expect(second).toEqual({ xp: 0, levelsUnlocked: [], lessonsCompleted: [], achievements: [] });
    expect(s.getSnapshot().doc).toBe(docAfterFirst);
    expect(seen).toHaveLength(1);
    // Concurrent duplicates also award once.
    const s2 = mk(createMemoryRepos());
    const [x, y] = await Promise.all([
      s2.recordEvents([{ k: 'lesson', key: 'l3' }]),
      s2.recordEvents([{ k: 'lesson', key: 'l3' }]),
    ]);
    expect(x.xp + y.xp).toBe(20);
  });

  it('reports newly unlocked levels once, and persists them', async () => {
    const repos = createMemoryRepos();
    const s = mk(repos);
    const six = ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'].map((key) => ({ k: 'lesson' as const, key }));
    expect((await s.recordEvents(six)).levelsUnlocked).toEqual([]);
    // 7th lesson alone is not enough: the challenge (l10) is also required.
    expect((await s.recordEvents([{ k: 'lesson', key: 'l7' }])).levelsUnlocked).toEqual([]);
    await s.recordEvents([{ k: 'lesson', key: 'l8' }, { k: 'lesson', key: 'l9' }]);
    const award = await s.recordEvents([{ k: 'lesson', key: 'l10' }]);
    expect(award.levelsUnlocked).toEqual([2]);
    expect(s.getSnapshot().doc.unlockedLevels).toContain(2);
    expect((await s.recordEvents([{ k: 'lesson', key: 'l8' }])).levelsUnlocked).toEqual([]);
    await s.flush();
    expect((await repos.progress.get())?.unlockedLevels).toEqual([1, 2]);
  });

  it('keeps migrated progress and never double-awards an imported lesson', async () => {
    const repos = createMemoryRepos();
    const legacy = { getItem: (k: string) => (k === LEGACY_PROGRESS_KEY ? JSON.stringify({ completed: { l1: 10 } }) : null) };
    const s = mk(repos, legacy);
    await s.init();
    expect(xp(s.getSnapshot().doc)).toBe(20);
    const award = await s.recordEvents([{ k: 'lesson', key: 'l1' }]);
    expect(award.xp).toBe(0);
    expect(xp(s.getSnapshot().doc)).toBe(20);
  });

  it('exposes the recovery state when migration fails and leaves data untouched', async () => {
    const repos = createMemoryRepos();
    const bad = { getItem: () => '{not json' };
    const s = mk(repos, bad);
    await s.init();
    expect(getRecoveryState()?.raw).toBe('{not json');
    expect(s.getSnapshot().doc.events).toEqual([]);
    expect(await repos.progress.get()).toBeNull();
  });

  it('updates profile, onboarding and weekly goal, validating the goal', async () => {
    const repos = createMemoryRepos();
    const s = mk(repos);
    await s.updateProfile({ displayName: 'Priya' });
    await s.setOnboarded({ experience: 'some', preference: 'voice' });
    await s.setWeeklyGoal(5);
    await s.setWeeklyGoal(0);
    await s.setWeeklyGoal(2.5);
    const d = s.getSnapshot().doc;
    expect(d.profile).toEqual({ displayName: 'Priya', experience: 'some', preference: 'voice' });
    expect(d.onboardedAt).toBe(NOW.toISOString());
    expect(d.weeklyGoal).toBe(5);
    await s.flush();
    expect(await repos.progress.get()).toEqual(d);
  });

  it('reports a save failure without losing the in-memory document', async () => {
    const repos = createMemoryRepos();
    const s = mk(repos);
    await s.init();
    vi.spyOn(repos.progress, 'put').mockRejectedValueOnce(new Error('disk full'));
    await s.recordEvents([{ k: 'lesson', key: 'l4' }]);
    await s.flush();
    expect(s.getSnapshot().error).toBe('disk full');
    expect(xp(s.getSnapshot().doc)).toBe(20);
    await s.recordEvents([{ k: 'lesson', key: 'l5' }]);
    await s.flush();
    expect(s.getSnapshot().error).toBeNull();
  });
});
