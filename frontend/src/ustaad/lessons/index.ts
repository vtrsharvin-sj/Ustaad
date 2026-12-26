// Ustaad lessons, schema v2. LESSONS is sorted by lesson number.
import type { LessonV2 } from '../core/types';
import { level1 } from './level1';
import { level2 } from './level2';
import { level3 } from './level3';
import { level4 } from './level4';
import { level5 } from './level5';

export const LESSONS: LessonV2[] = [...level1, ...level2, ...level3, ...level4, ...level5].sort(
  (a, b) => a.num - b.num,
);

const BY_ID: ReadonlyMap<string, LessonV2> = new Map(LESSONS.map((l) => [l.id, l]));

export function getLesson(id: string): LessonV2 | undefined {
  return BY_ID.get(id);
}
