// Task 9.14: guidanceFor and effectiveDifficulty (design: Wiring guide, Difficulty table).
// Validates: Requirements 13.12, 13.13, 13.14, 13.15, 13.16
import { describe, expect, it } from 'vitest';
import { effectiveDifficulty, guidanceFor, type WiringDifficulty } from '../../ustaad/core/guidance';
import { guideVisibility } from '../../ustaad/components/WiringGuide/target';

describe('guidanceFor', () => {
  const cases: Array<[WiringDifficulty, boolean, object]> = [
    ['guided', false, { pinHighlights: true, animatedPath: true, checklist: 'full', hintsAllowed: Infinity, showMistakeDetail: true }],
    ['guided', true, { pinHighlights: true, animatedPath: true, checklist: 'full', hintsAllowed: Infinity, showMistakeDetail: true }],
    ['practice', false, { pinHighlights: false, animatedPath: false, checklist: 'full', hintsAllowed: 3, showMistakeDetail: true }],
    ['practice', true, { pinHighlights: false, animatedPath: false, checklist: 'full', hintsAllowed: 3, showMistakeDetail: true }],
    ['challenge', false, { pinHighlights: false, animatedPath: false, checklist: 'count', hintsAllowed: 0, showMistakeDetail: false }],
    ['challenge', true, { pinHighlights: false, animatedPath: false, checklist: 'full', hintsAllowed: 3, showMistakeDetail: true }],
  ];
  it.each(cases)('%s (checked=%s)', (d, checked, expected) => {
    expect(guidanceFor(d, 0, checked)).toMatchObject(expected);
  });

  it('counts hints remaining without ever going negative', () => {
    expect(guidanceFor('practice', 1).hintsRemaining).toBe(2);
    expect(guidanceFor('practice', 3).hintsRemaining).toBe(0);
    expect(guidanceFor('challenge', 2).hintsRemaining).toBe(0);
    expect(guidanceFor('challenge', 2, true).hintsRemaining).toBe(1);
    expect(guidanceFor('guided', 3).hintsRemaining).toBe(Infinity);
  });

  it('only Guided draws rings and the path; a level-3 hint rings the pins in any difficulty but draws no path', () => {
    expect(guideVisibility('guided', false)).toEqual({ rings: true, path: true });
    for (const d of ['practice', 'challenge'] as const) {
      expect(guideVisibility(d, false)).toEqual({ rings: false, path: false });
      expect(guideVisibility(d, true)).toEqual({ rings: true, path: false });
    }
  });
});

describe('effectiveDifficulty', () => {
  it('uses the learner default, then the per-topic override', () => {
    expect(effectiveDifficulty({ isChallenge: false }, null, 'practice')).toBe('practice');
    expect(effectiveDifficulty({ isChallenge: false }, 'guided', 'practice')).toBe('guided');
  });
  it('forces Challenge on Module assessment topics whatever the learner chose', () => {
    expect(effectiveDifficulty({ isChallenge: true }, 'guided', 'guided')).toBe('challenge');
    expect(effectiveDifficulty({ isChallenge: true }, null, 'practice')).toBe('challenge');
  });
});
