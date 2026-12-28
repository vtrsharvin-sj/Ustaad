// The app's topic-completion store, wired to the real progress store and lesson session.
import { LESSONS } from '../lessons';
import { lessonSession } from './lessonSession';
import { progressStore } from './progressStore';
import { createTopicCompletion } from './topicCompletion';

export const topicCompletion = createTopicCompletion({
  onAward: (cb) => progressStore.onAward(cb),
  session: {
    subscribe: (cb) => lessonSession.subscribe(cb),
    get: () => {
      const s = lessonSession.getSnapshot();
      return { lessonId: s.lesson?.id ?? null, startId: s.startId };
    },
  },
  getDoc: () => progressStore.getSnapshot().doc,
  lessons: LESSONS,
});
