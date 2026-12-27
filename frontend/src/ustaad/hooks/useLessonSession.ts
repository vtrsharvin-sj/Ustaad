import { useSyncExternalStore } from 'react';
import { lessonSession, type SessionSnapshot } from '../services/lessonSession';

/** React view of the shared lesson session. Safe to mount late: the session lives outside React. */
export function useLessonSession(): SessionSnapshot & {
  start: (lessonId: string, step?: number) => Promise<void>;
  goto: (index: number) => void;
  acknowledge: () => void;
  dispatch: (event: import('../core/lessonMachine').LessonEvent) => void;
  getSignal: () => AbortSignal;
  onStopNarration: (cb: () => void) => () => void;
} {
  const snap = useSyncExternalStore(lessonSession.subscribe, lessonSession.getSnapshot, lessonSession.getSnapshot);
  return {
    ...snap,
    start: lessonSession.start,
    goto: lessonSession.goto,
    acknowledge: lessonSession.acknowledge,
    dispatch: lessonSession.dispatch,
    getSignal: lessonSession.getSignal,
    onStopNarration: lessonSession.onStopNarration,
  };
}
