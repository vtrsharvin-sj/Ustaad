import { describe, expect, it } from 'vitest';
import { mergeAccountChanges } from '../../ustaad/services/accountMerge';
import type { LearningSnapshot } from '../../ustaad/services/accountSync';
import { DEFAULT_PREFS } from '../../ustaad/services/storage/prefs';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';
import { streak } from '../../ustaad/core/gamification';
import { xp } from '../../ustaad/core/progression';

function snapshot(): LearningSnapshot {
  return {
    progress: defaultProgressDoc(),
    projects: [{ id: 'p1', name: 'LED', board: 'uno', createdAt: '2026-01-01', updatedAt: '2026-01-01', payload: {} }],
    workspaces: [],
    prefs: structuredClone(DEFAULT_PREFS),
  };
}

describe('account sync merge', () => {
  it('retains both study days without awarding XP twice for the same step', () => {
    const base = snapshot(), local = structuredClone(base), remote = structuredClone(base);
    local.progress.events.push({ k: 'step', key: 'l1#0', at: '2026-01-02T12:00:00', assisted: false });
    remote.progress.events.push({ k: 'step', key: 'l1#0', at: '2026-01-01T12:00:00', assisted: false });
    const merged = mergeAccountChanges(base, local, remote);
    expect(streak(merged.progress, new Date(2026, 0, 2))).toBe(2);
    expect(xp(merged.progress)).toBe(5);
    expect(mergeAccountChanges(base, local, merged)).toEqual(merged);
  });

  it('combines progress and settings edited on different devices', () => {
    const base = snapshot(), local = structuredClone(base), remote = structuredClone(base);
    local.progress.events.push({ k: 'lesson', key: 'l1', at: '2026-01-02' });
    local.prefs.theme = 'light';
    remote.progress.events.push({ k: 'lesson', key: 'l2', at: '2026-01-03' });
    remote.prefs.narration.speed = 1.5;
    remote.progress.weeklyGoal = 5;
    const merged = mergeAccountChanges(base, local, remote);
    expect(merged.progress.events.map(e => e.key).sort()).toEqual(['l1', 'l2']);
    expect(merged.progress.weeklyGoal).toBe(5);
    expect(merged.prefs.theme).toBe('light');
    expect(merged.prefs.narration.speed).toBe(1.5);
  });

  it('propagates deletion when unchanged and preserves an independently edited project', () => {
    const base = snapshot(), local = structuredClone(base), remote = structuredClone(base);
    local.projects = [];
    expect(mergeAccountChanges(base, local, remote).projects).toEqual([]);
    remote.projects[0].name = 'Updated LED';
    remote.projects[0].updatedAt = '2026-01-04';
    expect(mergeAccountChanges(base, local, remote).projects[0].name).toBe('Updated LED');
  });

  it('restores remote profile and project changes on an unchanged device', () => {
    const base = snapshot(), remote = structuredClone(base);
    remote.progress.profile.displayName = 'Meena';
    remote.projects[0].name = 'Sensor';
    const merged = mergeAccountChanges(base, base, remote);
    expect(merged.progress.profile.displayName).toBe('Meena');
    expect(merged.projects[0].name).toBe('Sensor');
  });
});
