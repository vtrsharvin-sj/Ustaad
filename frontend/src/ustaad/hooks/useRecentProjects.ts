import { useCallback, useEffect, useState } from 'react';
import { initStorage } from '../services/storage/db';
import type { ProjectDoc } from '../services/storage/types';

export interface RecentProjects {
  projects: ProjectDoc[];
  loading: boolean;
  error: string | null;
  retry: () => void;
}

/** The learner's most recently edited projects, newest first, read through the ProjectRepo. */
export function useRecentProjects(limit = 3): RecentProjects {
  const [projects, setProjects] = useState<ProjectDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    initStorage()
      .then((repos) => repos.projects.list())
      .then((all) => {
        if (cancelled) return;
        const sorted = [...all].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        setProjects(sorted.slice(0, limit));
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [limit, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { projects, loading, error, retry };
}
