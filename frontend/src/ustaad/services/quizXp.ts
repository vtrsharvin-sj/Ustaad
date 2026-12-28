// What a correct quiz answer actually earned. The amount is never assumed: it is read from the progress store's
// document after the store recorded the answer, as the XP the quiz event adds (computed by the same `xp` function
// the dashboard uses). A quiz that was already earned, or a topic in review (no events recorded), earns nothing.
import { xp as totalXp } from '../core/progression';
import type { ProgressDoc } from './storage/types';
import { progressStore, type ProgressStore } from './progressStore';

export const quizKey = (lessonId: string, step: number): string => `${lessonId}#${step}`;

export const hasQuizEvent = (doc: ProgressDoc, key: string): boolean => doc.events.some((e) => e.k === 'quiz' && e.key === key);

/** XP that this quiz's event contributes to the document (0 when the document has no such event). */
export function quizEventXp(doc: ProgressDoc, key: string): number {
  if (!hasQuizEvent(doc, key)) return 0;
  const without: ProgressDoc = { ...doc, events: doc.events.filter((e) => !(e.k === 'quiz' && e.key === key)) };
  return totalXp(doc) - totalXp(without);
}

export interface WatchOptions {
  store?: Pick<ProgressStore, 'getSnapshot' | 'onAward'>;
  /** How long to wait for the store to record the answer before concluding nothing was awarded. */
  timeoutMs?: number;
}

/**
 * Run `dispatch` (which reports the correct answer to the lesson session) and resolve with the XP the quiz newly
 * earned: 0 when it had been earned before or the store recorded nothing.
 */
export function awardForQuiz(key: string, dispatch: () => void, opts: WatchOptions = {}): Promise<number> {
  const store = opts.store ?? progressStore;
  const timeoutMs = opts.timeoutMs ?? 2500;
  const before = hasQuizEvent(store.getSnapshot().doc, key);
  return new Promise<number>((resolve) => {
    if (before) {
      dispatch();
      resolve(0);
      return;
    }
    let off: (() => void) | null = null;
    const timer = setTimeout(() => { off?.(); resolve(0); }, timeoutMs);
    off = store.onAward(() => {
      const doc = store.getSnapshot().doc;
      if (!hasQuizEvent(doc, key)) return;
      clearTimeout(timer);
      off?.();
      resolve(quizEventXp(doc, key));
    });
    dispatch();
  });
}
