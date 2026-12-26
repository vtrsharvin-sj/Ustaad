// Per-topic workspaces (task 7.7): each topic keeps its own circuit and code in LessonWorkspaceRepo.
// Starting a topic restores the saved workspace when there is one, otherwise loads the starter.
// This module never touches ProjectRepo: personal projects are separate records.
import type { LessonV2 } from '../core/types';
import { loadLessonIntoWorkspace } from './lessonLauncher';
import { saveStatus } from './saveStatus';
import { initStorage } from './storage/db';
import type { LessonWorkspaceDoc, LessonWorkspaceRepo } from './storage/types';
import { applyWorkspace, captureWorkspace, type WorkspaceSnapshot } from './workspaceSnapshot';

/** Debounce for autosave (design: within 2s). */
export const AUTOSAVE_DELAY_MS = 1500;
/** Changes this soon after a load or reset are the loader settling, not edits. */
export const QUIET_AFTER_LOAD_MS = 600;

export interface TopicWorkspaceDeps {
  getRepo(): Promise<LessonWorkspaceRepo>;
  capture(): WorkspaceSnapshot;
  apply(snap: WorkspaceSnapshot): void;
  loadStarter(lesson: LessonV2): Promise<boolean>;
  now(): string;
  nowMs(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export const realTopicDeps: TopicWorkspaceDeps = {
  getRepo: () => initStorage().then((r) => r.lessonWorkspaces),
  capture: captureWorkspace,
  apply: applyWorkspace,
  loadStarter: loadLessonIntoWorkspace,
  now: () => new Date().toISOString(),
  nowMs: () => Date.now(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

/** A saved document is usable only for the same content version of the same topic. */
export function toSnapshot(doc: LessonWorkspaceDoc): WorkspaceSnapshot | null {
  const files = doc.files;
  if (!files || typeof files !== 'object' || Array.isArray(files)) return null;
  if (!Array.isArray(doc.components) || !Array.isArray(doc.wires) || !Array.isArray(doc.boards)) return null;
  return {
    files: files as WorkspaceSnapshot['files'],
    activeGroupId: doc.activeGroupId ?? '',
    components: doc.components,
    wires: doc.wires,
    boards: doc.boards,
    activeBoardId: doc.activeBoardId ?? null,
  };
}

export function createTopicWorkspace(deps: TopicWorkspaceDeps) {
  let dirtyFor: { lessonId: string; contentVersion: number; step: number } | null = null;
  let timer: unknown = null;
  /** Serialises writes so a slow earlier save cannot overwrite a later one. */
  let chain: Promise<void> = Promise.resolve();
  /** Store changes made while the workspace is being replaced are not learner edits. */
  let busy = 0;
  let quietUntil = 0;

  async function replacing<T>(fn: () => Promise<T>): Promise<T> {
    busy++;
    try {
      return await fn();
    } finally {
      busy--;
      // Velxio's loaders settle a little after they resolve (board setup, library checks).
      quietUntil = deps.nowMs() + QUIET_AFTER_LOAD_MS;
    }
  }

  function cancelTimer(): void {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
  }

  async function write(target: { lessonId: string; contentVersion: number; step: number }): Promise<void> {
    const snap = deps.capture();
    const doc: LessonWorkspaceDoc = {
      lessonId: target.lessonId,
      contentVersion: target.contentVersion,
      step: target.step,
      files: snap.files,
      components: snap.components,
      wires: snap.wires,
      boards: snap.boards,
      activeGroupId: snap.activeGroupId,
      activeBoardId: snap.activeBoardId,
      savedAt: deps.now(),
    };
    try {
      const repo = await deps.getRepo();
      await repo.put(doc);
      // A newer change may have arrived while writing; keep showing "Saving" then.
      if (!dirtyFor) saveStatus.set('saved');
    } catch {
      saveStatus.set('error');
    }
  }

  const api = {
    /** Note that the open topic changed. Saves after the debounce. */
    markDirty(lesson: Pick<LessonV2, 'id' | 'contentVersion'>, step: number): void {
      if (busy > 0 || deps.nowMs() < quietUntil) return;
      dirtyFor = { lessonId: lesson.id, contentVersion: lesson.contentVersion, step };
      saveStatus.set('saving');
      cancelTimer();
      timer = deps.setTimer(() => {
        timer = null;
        void api.flush();
      }, AUTOSAVE_DELAY_MS);
    },
    /** Write pending changes now (pagehide, hidden tab, switching topic). */
    flush(): Promise<void> {
      cancelTimer();
      const target = dirtyFor;
      if (!target) return chain;
      dirtyFor = null;
      chain = chain.then(() => write(target));
      return chain;
    },
    /** Drop pending changes without writing (the workspace is about to be replaced on purpose). */
    discardPending(): void {
      cancelTimer();
      dirtyFor = null;
    },
    hasPending: () => dirtyFor !== null,
    /**
     * Put the topic on the canvas: the saved workspace when it matches this content version,
     * otherwise the starter. Resolves like loadLessonIntoWorkspace (false when superseded).
     */
    async load(lesson: LessonV2, isStale: () => boolean = () => false): Promise<boolean> {
      return replacing(async () => {
        await chain;
        let saved: LessonWorkspaceDoc | undefined;
        try {
          saved = await (await deps.getRepo()).get(lesson.id);
        } catch {
          saved = undefined;
        }
        const snap = saved && saved.contentVersion === lesson.contentVersion ? toSnapshot(saved) : null;
        if (isStale()) return false;
        if (snap) {
          deps.apply(snap);
          saveStatus.set('saved');
          return true;
        }
        saveStatus.reset();
        return deps.loadStarter(lesson);
      });
    },
    /** Forget the saved workspace and load the starter circuit and code. */
    async reset(lesson: LessonV2): Promise<boolean> {
      cancelTimer();
      dirtyFor = null;
      return replacing(async () => {
        await chain;
        try {
          await (await deps.getRepo()).delete(lesson.id);
        } catch {
          /* nothing saved */
        }
        saveStatus.reset();
        return deps.loadStarter(lesson);
      });
    },
  };
  return api;
}

export const topicWorkspace = createTopicWorkspace(realTopicDeps);
