import { describe, it, expect } from 'vitest';
import { LESSONS, getLesson } from '../../ustaad/lessons';
import { SKILL_IDS, ILLUSTRATION_IDS } from '../../ustaad/lessons/schema';

describe('lessons schema v2', () => {
  it('has 50 lessons sorted by num, reachable by getLesson', () => {
    expect(LESSONS.map((l) => l.num)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    for (const l of LESSONS) expect(getLesson(l.id)).toBe(l);
    expect(getLesson('nope')).toBeUndefined();
  });
  it('sets v2 fields; challenges are 10/20/30/40/50', () => {
    for (const l of LESSONS) {
      expect(l.contentVersion).toBe(1);
      expect(l.skills.length).toBeGreaterThan(0);
      l.skills.forEach((s) => expect(SKILL_IDS).toContain(s));
      expect(ILLUSTRATION_IDS).toContain(l.illustration);
      expect(l.isChallenge).toBe([10, 20, 30, 40, 50].includes(l.num));
    }
  });
  // v1 field equality with the fixture lives in lessons-regression.test.ts
});
