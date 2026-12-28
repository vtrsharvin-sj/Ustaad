// Remembers what the learner earned in the topic they have open, so the completion screen can show
// real numbers. It listens to two real sources and invents nothing:
//   - progressStore awards: XP is summed over every award received since this topic was started
//     (steps, quiz, and the +20 topic bonus are separate events, so the sum is the real total)
//   - the lesson session: starting (or restoring) a topic resets the tally
// A completion exists only when an award reports this topic's lesson event as NEW. Reopening a
// finished topic, a reload, and review all record nothing, so they never claim XP.
import { allTopicsDone, moduleStatus } from '../core/celebration';
import type { ProgLesson } from '../core/progression';
import type { ProgressDoc } from './storage/types';
import type { Award } from './progressStore';

export interface TopicCompletion {
  lessonId: string;
  /** XP actually awarded in this topic since it was started (>= 20 for a new completion). */
  xp: number;
  /** Modules that became unlocked by this completion. */
  levelsUnlocked: number[];
  /** Achievement ids earned for the first time by this completion. */
  achievements: string[];
  /** Module number when this completion finished the module's last topic. */
  moduleCompleted: number | null;
  courseCompleted: boolean;
  /** True until the module/course dialog has been closed. */
  dialogPending: boolean;
}

export interface TopicCompletionState {
  /** The topic the tally belongs to. */
  lessonId: string | null;
  /** XP awarded since the topic was started. */
  xp: number;
  /** Set when this topic was newly completed in this session and has not been reviewed since. */
  completion: TopicCompletion | null;
}

export interface TopicCompletionDeps {
  /** Subscribe to progress awards. */
  onAward(cb: (a: Award) => void): () => void;
  /** Subscribe to lesson-session changes; `get` returns the current topic and its start counter. */
  session: { subscribe(cb: () => void): () => void; get(): { lessonId: string | null; startId: number } };
  getDoc(): ProgressDoc;
  lessons: readonly ProgLesson[];
}

const EMPTY: TopicCompletionState = { lessonId: null, xp: 0, completion: null };

export function createTopicCompletion(deps: TopicCompletionDeps) {
  let state: TopicCompletionState = EMPTY;
  let lastStart = -1;
  const listeners = new Set<() => void>();
  const set = (next: TopicCompletionState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  const syncSession = () => {
    const s = deps.session.get();
    if (s.startId === lastStart) return;
    lastStart = s.startId;
    // A new start (or restore) of a topic begins a fresh tally. A restore is never a completion.
    set({ lessonId: s.lessonId, xp: 0, completion: null });
  };

  const stopSession = deps.session.subscribe(syncSession);
  syncSession();

  const stopAward = deps.onAward((award) => {
    const here = state.lessonId;
    if (!here) return;
    const xp = state.xp + award.xp;
    let completion = state.completion;
    if (completion) {
      completion = { ...completion, xp };
    } else if (award.lessonsCompleted.includes(here)) {
      const lesson = deps.lessons.find((l) => l.id === here);
      const doc = deps.getDoc();
      const mod = lesson ? moduleStatus(doc, deps.lessons, lesson.level) : null;
      const moduleCompleted = mod?.complete ? mod.level : null;
      const courseCompleted = allTopicsDone(doc, deps.lessons);
      completion = {
        lessonId: here,
        xp,
        levelsUnlocked: [...award.levelsUnlocked],
        achievements: [...award.achievements],
        moduleCompleted,
        courseCompleted,
        dialogPending: award.levelsUnlocked.length > 0 || moduleCompleted !== null || courseCompleted,
      };
    }
    set({ ...state, xp, completion });
  });

  return {
    getSnapshot: (): TopicCompletionState => state,
    subscribe(l: () => void): () => void {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    /** The learner chose "Review topic": from here on the topic is shown as a review, with no XP claims. */
    markReviewed(lessonId: string): void {
      if (state.completion?.lessonId !== lessonId) return;
      set({ ...state, completion: null });
    },
    /** The module/course dialog was closed. */
    dismissDialog(): void {
      if (!state.completion?.dialogPending) return;
      set({ ...state, completion: { ...state.completion, dialogPending: false } });
    },
    dispose(): void {
      stopSession();
      stopAward();
    },
  };
}

export type TopicCompletionStore = ReturnType<typeof createTopicCompletion>;
