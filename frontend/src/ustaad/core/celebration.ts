// Pure rules behind the completion screens (task 13.9). Every number comes from the progress
// document; nothing here reads the clock, storage or the DOM.
import type { ProgressDoc } from '../services/storage/types';
import {
  completedLessonIds,
  isLevelUnlocked,
  LESSONS_PER_LEVEL_REQUIRED,
  recommendedTarget,
  unlockRequirements,
  type ProgLesson,
} from './progression';

export interface ModuleStatus {
  level: number;
  done: number;
  total: number;
  /** done / total in [0, 1]. */
  fraction: number;
  /** Topics needed before the next module opens (7). */
  required: number;
  assessmentId: string | null;
  assessmentNum: number | null;
  assessmentDone: boolean;
  /** The module after this one; null for the last module. */
  nextModule: number | null;
  /** Remaining conditions for the next module (exactly the real unlock rule); null for the last module. */
  nextRequirements: { satisfied: boolean; lessonsNeeded: number; challengeDone: boolean } | null;
  /** True when every topic of the module is done. */
  complete: boolean;
}

export function moduleStatus(doc: ProgressDoc, lessons: readonly ProgLesson[], level: number): ModuleStatus {
  const group = lessons.filter((l) => l.level === level);
  const done = completedLessonIds(doc);
  const n = group.filter((l) => done.has(l.id)).length;
  const challenge = group.find((l) => l.isChallenge) ?? null;
  const hasNext = lessons.some((l) => l.level === level + 1);
  const req = hasNext ? unlockRequirements(level + 1, doc, lessons) : null;
  return {
    level,
    done: n,
    total: group.length,
    fraction: group.length ? n / group.length : 0,
    required: LESSONS_PER_LEVEL_REQUIRED,
    assessmentId: challenge?.id ?? null,
    assessmentNum: challenge?.num ?? null,
    assessmentDone: challenge ? done.has(challenge.id) : false,
    nextModule: hasNext ? level + 1 : null,
    nextRequirements: req ? { satisfied: req.satisfied, lessonsNeeded: req.lessonsNeeded, challengeDone: req.challengeDone } : null,
    complete: group.length > 0 && n === group.length,
  };
}

/**
 * The topic to suggest after `lessonId`: the next unfinished, unlocked topic that comes later in the
 * course, otherwise the first unfinished unlocked topic anywhere. Never the topic itself. Null when
 * nothing is open.
 */
export function nextTopicAfter(doc: ProgressDoc, lessons: readonly ProgLesson[], lessonId: string): ProgLesson | null {
  const here = lessons.find((l) => l.id === lessonId);
  const done = completedLessonIds(doc);
  const open = (l: ProgLesson) => l.id !== lessonId && !done.has(l.id) && isLevelUnlocked(l.level, doc, lessons);
  const sorted = [...lessons].sort((a, b) => a.num - b.num);
  const later = here ? sorted.find((l) => l.num > here.num && open(l)) : undefined;
  if (later) return later;
  const target = recommendedTarget(doc, lessons, null);
  const fallback = target ? lessons.find((l) => l.id === target.lessonId) : undefined;
  return fallback && fallback.id !== lessonId ? fallback : null;
}

export function allTopicsDone(doc: ProgressDoc, lessons: readonly ProgLesson[]): boolean {
  const done = completedLessonIds(doc);
  return lessons.length > 0 && lessons.every((l) => done.has(l.id));
}

/** First topic of a module (lowest number), for the "Start Module N" action. */
export function firstTopicOfModule(lessons: readonly ProgLesson[], level: number): ProgLesson | null {
  return [...lessons].filter((l) => l.level === level).sort((a, b) => a.num - b.num)[0] ?? null;
}
