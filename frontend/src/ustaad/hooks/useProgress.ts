import { useMemo, useSyncExternalStore } from 'react';
import {
  completedLessonIds,
  isLevelUnlocked as levelUnlocked,
  lessonState as stateOf,
  mastery,
  recommendedTarget,
  stats as computeStats,
  unlockedLevels,
  unlockRequirements,
  xp as computeXp,
  type LessonState,
  type ProgLesson,
  type Stats,
  type UnlockRequirements,
} from '../core/progression';
import type { SkillId } from '../core/types';
import { LESSONS } from '../lessons';
import { progressStore, type ProgressSnapshot, type ProgressStore } from '../services/progressStore';
import { useTeacherMode } from '../services/teacherMode';
import type { ProgressDoc } from '../services/storage/types';
import { usePrefs } from './usePrefs';

export interface ProgressView {
  doc: ProgressDoc;
  loading: boolean;
  error: string | null;
  stats: Stats;
  xp: number;
  completed: ReadonlySet<string>;
  /** Stored levels plus eligible ones. The teacher-mode override is not included. */
  unlocked: number[];
  mastery: Partial<Record<SkillId, number>>;
  /** True under teacher mode (dev builds only), which unlocks every level for viewing. */
  teacherMode: boolean;
  isLevelUnlocked(level: number): boolean;
  unlockRequirements(level: number): UnlockRequirements;
  lessonState(lesson: ProgLesson): LessonState;
  recommended: { lessonId: string; step: number } | null;
  recordEvents: ProgressStore['recordEvents'];
  updateProfile: ProgressStore['updateProfile'];
  setOnboarded: ProgressStore['setOnboarded'];
  setWeeklyGoal: ProgressStore['setWeeklyGoal'];
}

const SERVER_SNAPSHOT: ProgressSnapshot = {
  doc: { schema: 2, events: [], unlockedLevels: [1], profile: { experience: 'beginner', preference: 'hands-on' }, weeklyGoal: 3 },
  loading: true,
  error: null,
};

/** Just the stored snapshot (document, loading, error). Prefer useProgress for derived values. */
export function useProgressSnapshot(): ProgressSnapshot {
  return useSyncExternalStore(progressStore.subscribe, progressStore.getSnapshot, () => SERVER_SNAPSHOT);
}

/**
 * Progress document plus values derived from it with the pure core and LESSONS. Derived values
 * are memoised on the document, so they change only when progress does.
 * `now` is read once per document change, so the streak does not flicker between renders.
 */
export function useProgress(): ProgressView {
  const { doc, loading, error } = useProgressSnapshot();
  const [teacherMode] = useTeacherMode();
  const [prefs] = usePrefs();
  const lastLesson = prefs.lastLesson;

  return useMemo<ProgressView>(() => {
    const opts = { teacherMode };
    const now = new Date();
    return {
      doc,
      loading,
      error,
      stats: computeStats(doc, LESSONS, now, { lastLesson, teacherMode }),
      xp: computeXp(doc),
      completed: completedLessonIds(doc),
      unlocked: unlockedLevels(doc, LESSONS),
      mastery: mastery(doc, LESSONS),
      teacherMode,
      isLevelUnlocked: (level) => levelUnlocked(level, doc, LESSONS, opts),
      unlockRequirements: (level) => unlockRequirements(level, doc, LESSONS),
      lessonState: (lesson) => stateOf(lesson, doc, LESSONS, lastLesson, opts),
      recommended: recommendedTarget(doc, LESSONS, lastLesson, opts),
      recordEvents: progressStore.recordEvents,
      updateProfile: progressStore.updateProfile,
      setOnboarded: progressStore.setOnboarded,
      setWeeklyGoal: progressStore.setWeeklyGoal,
    };
  }, [doc, loading, error, lastLesson, teacherMode]);
}
