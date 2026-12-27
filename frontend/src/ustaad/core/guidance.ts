// What help the wiring guide gives in each Wiring_Difficulty (task 9.14; requirements 13.12 to 13.16; design: Wiring guide,
// Difficulty table). Pure: no React, no I/O.
//
//   Guided     next missing pair highlighted + animated path + full checklist + unlimited hints
//   Practice   no pin highlights, full checklist, up to 3 hints per step
//   Challenge  count only until "Check my circuit"; no hints until the circuit has been checked
//
// A level-3 hint rings the pins in any difficulty. That is a separate effect (requirement 15.3) and is not part of
// this table.
import { MAX_HINT_LEVEL } from './hintMachine';

export type WiringDifficulty = 'guided' | 'practice' | 'challenge';
export const WIRING_DIFFICULTIES: readonly WiringDifficulty[] = ['guided', 'practice', 'challenge'];

export interface Guidance {
  /** Rings and labels on the pins of the next missing connection. */
  pinHighlights: boolean;
  /** The animated path between those pins. */
  animatedPath: boolean;
  /** `full` lists every connection; `count` shows only how many are correct. */
  checklist: 'full' | 'count';
  /** Most hints the learner may use on the step: 0, 3 or Infinity (unlimited). */
  hintsAllowed: number;
  /** Hints still available (Infinity when unlimited). */
  hintsRemaining: number;
  /** The mistake explanations are shown (Challenge shows them only after Check my circuit). */
  showMistakeDetail: boolean;
}

/**
 * @param difficulty the effective difficulty of the topic
 * @param hintsUsed  hints already shown on this step (never lowers what was shown)
 * @param checked    the learner has pressed Check my circuit on this step
 */
export function guidanceFor(difficulty: WiringDifficulty, hintsUsed = 0, checked = false): Guidance {
  const used = Math.max(0, Math.floor(hintsUsed));
  const make = (allowed: number, rest: Omit<Guidance, 'hintsAllowed' | 'hintsRemaining'>): Guidance => ({
    ...rest,
    hintsAllowed: allowed,
    hintsRemaining: Math.max(0, allowed - used),
  });
  switch (difficulty) {
    case 'guided':
      return make(Infinity, { pinHighlights: true, animatedPath: true, checklist: 'full', showMistakeDetail: true });
    case 'practice':
      return make(MAX_HINT_LEVEL, { pinHighlights: false, animatedPath: false, checklist: 'full', showMistakeDetail: true });
    case 'challenge':
      return make(checked ? MAX_HINT_LEVEL : 0, {
        pinHighlights: false,
        animatedPath: false,
        checklist: checked ? 'full' : 'count',
        showMistakeDetail: checked,
      });
  }
}

/**
 * The difficulty that applies to a topic: Module assessment topics are always Challenge; otherwise the learner's
 * per-topic override, then the learner's default.
 */
export function effectiveDifficulty(
  topic: { isChallenge?: boolean },
  override: WiringDifficulty | null | undefined,
  preferred: WiringDifficulty,
): WiringDifficulty {
  if (topic.isChallenge) return 'challenge';
  return override ?? preferred;
}
