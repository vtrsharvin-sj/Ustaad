import { kv } from './db';
import type { ProjectDoc, ProjectRepo } from './types';

export function createIdbProjectRepo(): ProjectRepo {
  const s = kv<ProjectDoc>('projects');
  return {
    list: () => s.values(),
    get: (id) => s.get(id),
    put: (doc) => s.set(doc.id, doc),
    delete: (id) => s.del(id),
  };
}
