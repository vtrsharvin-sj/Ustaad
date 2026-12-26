import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { LESSONS } from '../../ustaad/lessons';
import { lessonState, completedLessonIds, unlockedLevels, type ProgLesson } from '../../ustaad/core/progression';
import { topicStatus } from '../../ustaad/components/Roadmap/TopicList';
import type { ProgressDoc } from '../../ustaad/services/storage/types';

// Topic access: a topic is reachable exactly when its module is unlocked by the rule
// (>= 7 topics of the previous module and its assessment; sticky; module 1 always).
const AT = '2025-01-15T10:00:00.000Z';
const docWith = (ids: string[], stored: number[] = [1]): ProgressDoc => ({
  schema: 2,
  events: ids.map((id) => ({ k: 'lesson' as const, key: id, at: AT })),
  unlockedLevels: stored,
  profile: { experience: 'beginner', preference: 'text' },
  weeklyGoal: 3,
});

/** Reference model, written independently of progression.ts. */
function modelUnlocked(done: Set<string>, stored: number[]): Set<number> {
  const out = new Set<number>([1, ...stored]);
  for (let n = 1; n < 5; n++) {
    const inLevel = LESSONS.filter((l) => l.level === n && done.has(l.id)).length;
    const assess = LESSONS.find((l) => l.level === n && l.isChallenge)!;
    if (inLevel >= 7 && done.has(assess.id)) out.add(n + 1);
  }
  return out;
}

const arbDone = fc.subarray(LESSONS.map((l) => l.id));
const arbStored = fc.subarray([1, 2, 3, 4, 5]);

describe('topic access follows module unlocks', () => {
  it('has 50 topics, 10 per module, with one assessment each', () => {
    expect(LESSONS).toHaveLength(50);
    for (let m = 1; m <= 5; m++) {
      expect(LESSONS.filter((l) => l.level === m)).toHaveLength(10);
      expect(LESSONS.filter((l) => l.level === m && l.isChallenge)).toHaveLength(1);
    }
  });

  it('reaches every topic exactly when its module is unlocked', () => {
    fc.assert(
      fc.property(arbDone, arbStored, (ids, stored) => {
        const doc = docWith(ids, stored);
        const unlocked = modelUnlocked(new Set(ids), stored);
        expect(new Set(unlockedLevels(doc, LESSONS))).toEqual(unlocked);
        for (const l of LESSONS as ProgLesson[]) {
          const state = lessonState(l, doc, LESSONS, null);
          const reachable = topicStatus(state, false) !== 'locked';
          const done = completedLessonIds(doc).has(l.id);
          // Completed topics stay reachable for review; otherwise reachability is the module rule.
          expect(reachable).toBe(done || unlocked.has(l.level));
          if (!done) expect(state === 'locked').toBe(!unlocked.has(l.level));
        }
      }),
      { numRuns: 200 },
    );
  });

  it('reaches every topic in teacher mode, whatever is completed', () => {
    fc.assert(
      fc.property(arbDone, arbStored, (ids, stored) => {
        const doc = docWith(ids, stored);
        for (const l of LESSONS) {
          const state = lessonState(l, doc, LESSONS, null, { teacherMode: true });
          expect(state).not.toBe('locked');
          expect(topicStatus(state, false)).not.toBe('locked');
        }
      }),
      { numRuns: 100 },
    );
  });

  it('keeps module 1 open and module 2 closed for a new learner', () => {
    const doc = docWith([]);
    expect(LESSONS.filter((l) => l.level === 1).every((l) => lessonState(l, doc, LESSONS, null) !== 'locked')).toBe(true);
    expect(LESSONS.filter((l) => l.level > 1).every((l) => lessonState(l, doc, LESSONS, null) === 'locked')).toBe(true);
  });
});
