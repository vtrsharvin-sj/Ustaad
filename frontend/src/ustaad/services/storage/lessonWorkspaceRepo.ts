import { kv } from './db';
import type { LessonWorkspaceDoc, LessonWorkspaceRepo } from './types';

export function createIdbLessonWorkspaceRepo(): LessonWorkspaceRepo {
  const s = kv<LessonWorkspaceDoc>('lessonWorkspaces');
  return {
    get: (id) => s.get(id),
    put: (doc) => s.set(doc.lessonId, doc),
    delete: (id) => s.del(id),
  };
}
