// Lesson duration estimate (design: Data Models > Progression logic, Duration).
// Pure: no React, DOM or storage imports.
import type { StepType } from './types';

export const STEP_BASE_MINUTES: Readonly<Record<StepType, number>> = {
  explain: 1,
  wire: 4,
  code: 3,
  run: 2,
  quiz: 2,
};

export interface DurationLesson {
  steps: ReadonlyArray<{ type: StepType; content: string }>;
}

export function countWords(text: string): number {
  const t = text.trim();
  return t === '' ? 0 : t.split(/\s+/).length;
}

/** max(3, round(sum over steps of (base[type] + words / 150 * 1.3))) */
export function estimateMinutes(lesson: DurationLesson): number {
  let total = 0;
  for (const s of lesson.steps) {
    total += STEP_BASE_MINUTES[s.type] + (countWords(s.content) / 150) * 1.3;
  }
  return Math.max(3, Math.round(total));
}
