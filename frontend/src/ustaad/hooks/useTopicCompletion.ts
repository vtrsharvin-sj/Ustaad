import { useCallback, useContext, useSyncExternalStore } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import { topicCompletion } from '../services/topicCompletionLive';
import type { TopicCompletionState, TopicCompletionStore } from '../services/topicCompletion';

/** React view of the live topic-completion store. */
export function useTopicCompletion(store: TopicCompletionStore = topicCompletion): TopicCompletionState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/**
 * Navigate inside the app when a router is present (the workspace, /editor), otherwise do a plain
 * page load. The tutor panel is also mounted by tests and tools without a router.
 */
export function useSafeNavigate(): (to: string) => void {
  const nav = useContext(UNSAFE_NavigationContext) as { navigator?: { push(to: string): void } } | null;
  const push = nav?.navigator?.push;
  return useCallback(
    (to: string) => {
      if (push) nav!.navigator!.push(to);
      else window.location.assign(to);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [push],
  );
}
