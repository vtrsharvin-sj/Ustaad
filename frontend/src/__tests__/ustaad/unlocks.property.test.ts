import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { assertProperty } from './setup';
import { LESSONS } from '../../ustaad/lessons';
import {
  addEvent,
  withUnlocks,
  unlockedLevels,
  eligibleLevels,
  unlockRequirements,
  type ProgLesson,
} from '../../ustaad/core/progression';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

const AT = '2025-01-15T10:00:00.000Z';
type SKey = `${string}#${number}`;

const emptyDoc = (stored: number[] = [1]): ProgressDoc => ({
  schema: 2,
  events: [],
  unlockedLevels: stored,
  profile: { experience: 'beginner', preference: 'text' },
  weeklyGoal: 3,
});

// Generated small lesson sets: 1..5 levels, a few lessons each, at most one challenge per level (sometimes none).
const arbLessonSet: fc.Arbitrary<ProgLesson[]> = fc
  .array(fc.record({ size: fc.integer({ min: 0, max: 10 }), challenge: fc.boolean() }), { minLength: 5, maxLength: 5 })
  .map((levels) => {
    const out: ProgLesson[] = [];
    levels.forEach((lv, i) => {
      for (let j = 0; j < lv.size; j++) {
        out.push({
          id: `g${i + 1}-${j}`,
          num: out.length + 1,
          level: i + 1,
          isChallenge: lv.challenge && j === lv.size - 1,
          steps: [{ type: 'explain', content: 'x' }],
        });
      }
    });
    return out;
  });

const arbLessons = fc.oneof({ weight: 1, arbitrary: fc.constant<ProgLesson[]>(LESSONS) }, { weight: 3, arbitrary: arbLessonSet });

// Event sequence generator drawing from a given lesson set.
function arbEvents(lessons: ProgLesson[]): fc.Arbitrary<ProgressEvent[]> {
  const ids = lessons.length ? lessons.map((l) => l.id) : ['none'];
  const idArb = fc.constantFrom(...ids);
  const skey = fc.tuple(idArb, fc.nat(5)).map(([l, n]) => `${l}#${n}` as SKey);
  return fc.array(
    fc.oneof(
      { weight: 4, arbitrary: idArb.map((id): ProgressEvent => ({ k: 'lesson', key: id, at: AT })) },
      { weight: 1, arbitrary: fc.record({ k: fc.constant('step' as const), key: skey, at: fc.constant(AT), assisted: fc.boolean() }) },
      { weight: 1, arbitrary: fc.record({ k: fc.constant('quiz' as const), key: skey, at: fc.constant(AT) }) },
    ),
    { maxLength: 80 },
  );
}

// Make completion likely: complete whole levels (with their challenge).
function arbCase() {
  return arbLessons.chain((lessons) =>
    fc.record({
      lessons: fc.constant(lessons),
      events: arbEvents(lessons),
      bulk: fc.subarray([1, 2, 3, 4, 5]),
      stored: fc.uniqueArray(fc.integer({ min: 1, max: 5 }), { maxLength: 5 }),
    }),
  );
}

function bulkEvents(lessons: ProgLesson[], levels: number[]): ProgressEvent[] {
  return lessons
    .filter((l) => levels.includes(l.level))
    .map((l): ProgressEvent => ({ k: 'lesson', key: l.id, at: AT }));
}

function referenceEligible(doc: ProgressDoc, lessons: ProgLesson[]): Set<number> {
  const done = new Set(doc.events.filter((e) => e.k === 'lesson').map((e) => e.key));
  const out = new Set<number>([1]);
  for (let n = 1; n <= 4; n++) {
    const inLevel = lessons.filter((l) => l.level === n);
    const count = inLevel.filter((l) => done.has(l.id)).length;
    const chDone = inLevel.some((l) => l.isChallenge && done.has(l.id));
    if (count === inLevel.length && chDone) out.add(n + 1); else break;
  }
  return out;
}

function build(doc: ProgressDoc, events: ProgressEvent[], lessons: ProgLesson[]) {
  const steps: ProgressDoc[] = [];
  let cur = doc;
  for (const e of events) {
    cur = withUnlocks(addEvent(cur, e), lessons);
    steps.push(cur);
  }
  return { final: cur, steps };
}

const TAG = 'Feature: ustaad-learning-platform, Property 8: Level unlock rule is a sequential reference model, independent of XP';

describe(TAG, () => {
  it('unlocked = eligible (reference), eligibility reference matches, requirements agree', () => {
    assertProperty(
      fc.property(arbCase(), ({ lessons, events, bulk, stored }) => {
        const doc0 = emptyDoc([1, ...stored.filter((x) => x !== 1)]);
        const all = [...bulkEvents(lessons, bulk), ...events];
        const { final } = build(doc0, all, lessons);
        const ref = referenceEligible(final, lessons);
        expect(new Set(eligibleLevels(final, lessons))).toEqual(ref);
        const expected = new Set(ref);
        expect(new Set(unlockedLevels(final, lessons))).toEqual(expected);
        for (let level = 1; level <= 5; level++) {
          expect(unlockRequirements(level, final, lessons).satisfied).toBe(ref.has(level));
          expect(unlockedLevels(final, lessons).includes(level)).toBe(expected.has(level));
        }
      }),
    );
  });

  it('is monotonic: the unlocked set (and stored set) never shrinks as events are appended', () => {
    assertProperty(
      fc.property(arbCase(), ({ lessons, events, bulk, stored }) => {
        let prev = new Set(unlockedLevels(emptyDoc([1, ...stored.filter((x) => x !== 1)]), lessons));
        let prevStored = new Set([1]);
        const doc0 = emptyDoc([1, ...stored.filter((x) => x !== 1)]);
        const { steps } = build(doc0, [...bulkEvents(lessons, bulk), ...events], lessons);
        for (const s of steps) {
          const now = new Set(unlockedLevels(s, lessons));
          for (const l of prev) expect(now.has(l)).toBe(true);
          for (const l of prevStored) expect(s.unlockedLevels.includes(l)).toBe(true);
          prev = now;
          prevStored = new Set(s.unlockedLevels);
        }
      }),
    );
  });

  it('is independent of quiz events and the assisted flag of step events', () => {
    assertProperty(
      fc.property(arbCase(), fc.boolean(), ({ lessons, events, bulk, stored }, flip) => {
        const doc0 = emptyDoc([1, ...stored.filter((x) => x !== 1)]);
        const base = [...bulkEvents(lessons, bulk), ...events];
        const noQuiz = base.filter((e) => e.k !== 'quiz');
        const flipped = base.map((e): ProgressEvent => (e.k === 'step' ? { ...e, assisted: flip ? !e.assisted : e.assisted } : e));
        const a = build(doc0, base, lessons).final;
        const b = build(doc0, noQuiz, lessons).final;
        const c = build(doc0, flipped, lessons).final;
        expect(unlockedLevels(b, lessons)).toEqual(unlockedLevels(a, lessons));
        expect(unlockedLevels(c, lessons)).toEqual(unlockedLevels(a, lessons));
        expect(withUnlocks(a, lessons).unlockedLevels).toEqual(withUnlocks(b, lessons).unlockedLevels);
        expect(a.unlockedLevels).toEqual(c.unlockedLevels);
      }),
    );
  });

  it('unlockRequirements(level) has no remaining conditions exactly when the level is eligible', () => {
    assertProperty(
      fc.property(arbCase(), ({ lessons, events, bulk }) => {
        const { final } = build(emptyDoc(), [...bulkEvents(lessons, bulk), ...events], lessons);
        const elig = new Set(eligibleLevels(final, lessons));
        for (let level = 1; level <= 5; level++) {
          const r = unlockRequirements(level, final, lessons);
          const empty = level === 1 || (lessons.filter(l => l.level < level).every(l => final.events.some(e => e.k === 'lesson' && e.key === l.id)) && r.challengeDone && elig.has(level - 1));
          expect(r.satisfied).toBe(empty);
          expect(empty).toBe(elig.has(level));
        }
      }),
    );
  });

  it('real lessons: completing 10 lessons incl. the challenge of a level unlocks the next, and it stays unlocked', () => {
    let doc = emptyDoc();
    for (let n = 1; n <= 4; n++) {
      const inLevel = LESSONS.filter((l) => l.level === n);
      const challenge = inLevel.find((l) => l.isChallenge)!;
      expect(challenge).toBeTruthy();
      const nine = inLevel.filter((l) => !l.isChallenge);
      for (const l of nine) doc = withUnlocks(addEvent(doc, { k: 'lesson', key: l.id, at: AT }), LESSONS);
      expect(unlockedLevels(doc, LESSONS)).not.toContain(n + 1);
      doc = withUnlocks(addEvent(doc, { k: 'lesson', key: challenge.id, at: AT }), LESSONS);
      expect(unlockedLevels(doc, LESSONS)).toContain(n + 1);
    }
    expect(doc.unlockedLevels).toEqual([1, 2, 3, 4, 5]);
  });
});
