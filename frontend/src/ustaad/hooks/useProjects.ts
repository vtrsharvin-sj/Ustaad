import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ALL_BOARDS,
  boardsInUse,
  filterProjects,
  sortProjects,
  type ProjectSort,
} from '../core/projectList';
import { useUstaadT } from '../i18n/useUstaadT';
import { projectsStore } from '../services/projectsStore';
import type { ProjectDoc, WorkspacePayload } from '../services/storage/types';

export interface UseProjects {
  loading: boolean;
  error: string | null;
  retry: () => void;
  /** Every project, unfiltered. */
  all: readonly ProjectDoc[];
  /** After search, board filter and sort. */
  visible: ProjectDoc[];
  boards: string[];
  query: string;
  setQuery: (q: string) => void;
  board: string;
  setBoard: (b: string) => void;
  sort: ProjectSort;
  setSort: (s: ProjectSort) => void;
  filtering: boolean;
  clearFilters: () => void;
  create: (input?: { name?: string; board?: string; payload?: WorkspacePayload }) => Promise<ProjectDoc>;
  rename: (id: string, name: string) => Promise<ProjectDoc | undefined>;
  duplicate: (id: string) => Promise<ProjectDoc | undefined>;
  remove: (id: string) => Promise<void>;
}

/** The My Projects list with search, board filter and sort, plus create/rename/duplicate/delete through ProjectRepo. */
export function useProjects(): UseProjects {
  const { t, lng } = useUstaadT();
  const state = useSyncExternalStore(projectsStore.subscribe, projectsStore.getSnapshot);
  const [query, setQuery] = useState('');
  const [board, setBoard] = useState(ALL_BOARDS);
  const [sort, setSort] = useState<ProjectSort>('updated');

  useEffect(() => {
    void projectsStore.load();
  }, []);

  // A board filter that no project matches any more (last project of that board deleted) falls back to All.
  const boards = useMemo(() => boardsInUse(state.projects), [state.projects]);
  const activeBoard = board === ALL_BOARDS || boards.includes(board) ? board : ALL_BOARDS;

  const visible = useMemo(
    () => sortProjects(filterProjects(state.projects, { query, board: activeBoard }), sort, lng),
    [state.projects, query, activeBoard, sort, lng],
  );

  const retry = useCallback(() => void projectsStore.load(), []);
  const clearFilters = useCallback(() => {
    setQuery('');
    setBoard(ALL_BOARDS);
  }, []);
  const create = useCallback<UseProjects['create']>(
    (input = {}) =>
      projectsStore.create({
        name: input.name ?? t('projects.defaultName'),
        board: input.board,
        payload: input.payload,
      }),
    [t],
  );
  const duplicate = useCallback(
    (id: string) => projectsStore.duplicate(id, t('projects.copySuffix')),
    [t],
  );

  return {
    loading: state.status === 'loading',
    error: state.status === 'error' ? state.error : null,
    retry,
    all: state.projects,
    visible,
    boards,
    query,
    setQuery,
    board: activeBoard,
    setBoard,
    sort,
    setSort,
    filtering: query.trim() !== '' || activeBoard !== ALL_BOARDS,
    clearFilters,
    create,
    rename: projectsStore.rename,
    duplicate,
    remove: projectsStore.remove,
  };
}
