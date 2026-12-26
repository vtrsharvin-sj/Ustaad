import { describe, it, expect } from 'vitest';
import { LESSONS } from '../../ustaad/lessons';
import { MODULES, getModule, moduleOfTopic } from '../../ustaad/lessons/modules';
import { estimateMinutes } from '../../ustaad/core/duration';
import en from '../../ustaad/i18n/en.json';
import hi from '../../ustaad/i18n/hi.json';
import ta from '../../ustaad/i18n/ta.json';

describe('MODULES', () => {
  it('has 5 modules of 10 topics matching LESSONS by level', () => {
    expect(MODULES).toHaveLength(5);
    for (const m of MODULES) {
      expect(m.topicIds).toHaveLength(10);
      expect(m.topicIds).toEqual(LESSONS.filter((l) => l.level === m.number).map((l) => l.id));
    }
  });
  it('uses the assessment ids 10/20/30/40/50', () => {
    expect(MODULES.map((m) => m.assessmentTopicId)).toEqual(['l10', 'l20', 'l30', 'l40', 'l50']);
    for (const m of MODULES) expect(m.topicIds).toContain(m.assessmentTopicId);
  });
  it('lists only skills present in its topics, and all of them', () => {
    for (const m of MODULES) {
      const topicSkills = new Set(LESSONS.filter((l) => m.topicIds.includes(l.id)).flatMap((l) => l.skills));
      expect(new Set(m.skills)).toEqual(topicSkills);
    }
  });
  it('has distinct illustrations and summed durations', () => {
    expect(new Set(MODULES.map((m) => m.illustration)).size).toBe(5);
    for (const m of MODULES) {
      const sum = LESSONS.filter((l) => m.topicIds.includes(l.id)).reduce((s, l) => s + estimateMinutes(l), 0);
      expect(m.durationMinutes).toBe(sum);
      expect(m.durationMinutes).toBeGreaterThan(0);
    }
  });
  it('has en/hi/ta text for every module', () => {
    for (const res of [en, hi, ta] as unknown as Array<Record<string, any>>) {
      for (const m of MODULES) {
        const key = String(m.number);
        expect(res.levels[key]).toBeTruthy();
        const t = res.module[key];
        expect(t.build.trim()).not.toBe('');
        expect(t.outcome.trim()).not.toBe('');
        expect(t.objectives).toHaveLength(m.objectiveCount);
        expect(m.objectiveCount).toBeGreaterThanOrEqual(2);
        expect(m.objectiveCount).toBeLessThanOrEqual(4);
        for (const o of t.objectives) expect(o.trim()).not.toBe('');
      }
    }
  });
  it('looks modules up', () => {
    expect(getModule(3)?.number).toBe(3);
    expect(getModule(6)).toBeUndefined();
    expect(moduleOfTopic('l44')?.number).toBe(5);
    expect(moduleOfTopic('nope')).toBeUndefined();
  });
});