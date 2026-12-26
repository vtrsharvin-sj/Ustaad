// Localised topic titles and taglines (Hindi, Tamil). English comes from the lesson data itself.
// Step body text is not handled here: it stays on the runtime translation path (task 11.8).
import { useMemo } from 'react';
import hi from './i18n/hi.json';
import ta from './i18n/ta.json';
import { useUstaadT } from '../i18n/useUstaadT';
import type { LessonV2 } from '../core/types';

export interface LocalizedLessonEntry {
  title: string;
  tagline: string;
  /** contentVersion of the lesson text this translation was written for. */
  v: number;
}

export interface LocalizedLesson {
  title: string;
  tagline: string;
  /** True when the English text is shown because the translation is missing, empty or out of date. */
  fallback: boolean;
}

export type LocalizableLesson = Pick<LessonV2, 'id' | 'title' | 'tagline'> & { contentVersion?: number };

const TABLES: Record<string, Record<string, LocalizedLessonEntry> | undefined> = {
  hi: hi as Record<string, LocalizedLessonEntry>,
  ta: ta as Record<string, LocalizedLessonEntry>,
};

/** `lng` is a short Ustaad language code ('en' | 'hi' | 'ta'); anything else is treated as English. */
export function localizeLesson(lesson: LocalizableLesson, lng: string): LocalizedLesson {
  // Lesson data keeps its original wording; learners see Module, not Level (task 19.1).
  const english = { title: lesson.title.replace(/^Level (\d+)/, 'Module $1'), tagline: lesson.tagline };
  const table = TABLES[lng];
  if (!table) return { ...english, fallback: false };
  const entry = table[lesson.id];
  const title = entry?.title?.trim();
  const tagline = entry?.tagline?.trim();
  if (!entry || !title || !tagline || entry.v !== (lesson.contentVersion ?? 1)) {
    return { ...english, fallback: true };
  }
  return { title, tagline, fallback: false };
}

/** Localised title/tagline of a lesson in the current Ustaad language. */
export function useLocalizedLesson(lesson: LocalizableLesson): LocalizedLesson;
export function useLocalizedLesson(lesson: LocalizableLesson | null | undefined): LocalizedLesson | null;
export function useLocalizedLesson(lesson: LocalizableLesson | null | undefined): LocalizedLesson | null {
  const { lng } = useUstaadT();
  return useMemo(() => (lesson ? localizeLesson(lesson, lng) : null), [lesson, lng]);
}
