import type { TFunction } from 'i18next';
import type { UnlockRequirements } from '../../core/progression';
import { getLesson } from '../../lessons';

/**
 * Localised text for what is still needed to unlock a module, from the real requirements.
 * Returns null when nothing is outstanding (or there are no requirements to describe).
 * The "level" parameter name is the internal id for a module; learners only see "Module".
 */
export function unlockText(t: TFunction, info: UnlockRequirements | null | undefined): string | null {
  if (!info || info.satisfied || info.prevLevel === null) return null;
  const level = info.prevLevel;
  const num = info.challengeLessonId ? getLesson(info.challengeLessonId)?.num : undefined;
  if (info.lessonsNeeded > 0 && !info.challengeDone) return t('lesson.unlock.both', { count: info.lessonsNeeded, level, num });
  if (info.lessonsNeeded > 0) return t('lesson.unlock.lessons', { count: info.lessonsNeeded, level });
  return t('lesson.unlock.challenge', { level, num });
}
