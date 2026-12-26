import { classifyTopic } from '../../core/layout';
import type { LessonV2 } from '../../core/types';

export type ActivityKey = 'explain' | 'wire' | 'code' | 'run' | 'quiz' | 'assessment' | 'done';

/** Activity for the step at `index` ("Build the circuit", "Answer the assessment", ...). */
export function activityAt(lesson: LessonV2, index: number): ActivityKey {
  if (index >= lesson.steps.length) return 'done';
  const type = lesson.steps[Math.max(0, index)].type;
  if (type === 'quiz' && classifyTopic(lesson) === 'assessment') return 'assessment';
  return type;
}

/** The activity after the current one, or null on the last step or when the topic is finished. */
export function nextActivity(lesson: LessonV2, index: number): ActivityKey | null {
  return index + 1 < lesson.steps.length ? activityAt(lesson, index + 1) : null;
}
