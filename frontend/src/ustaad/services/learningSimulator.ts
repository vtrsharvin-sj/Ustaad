import { getLesson } from '../lessons';
import { loadPrefs } from './storage/prefs';

/** Open the simulator inside the learner's existing topic and preserve its step. */
export function learningSimulatorPath(): string {
  const last = loadPrefs().lastLesson;
  const lesson = last ? getLesson(last.id) : undefined;
  const id = lesson?.id ?? 'l1';
  const step = lesson && last ? Math.min(last.step, Math.max(0, lesson.steps.length - 1)) : 0;
  return `/learn/${id}?step=${step}&simulator=1`;
}
