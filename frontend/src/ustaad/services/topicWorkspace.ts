// Per-topic workspaces (task 7.7): each topic keeps its own circuit and code in LessonWorkspaceRepo.
// Starting a topic restores the saved workspace when there is one, otherwise loads the starter.
// This module never touches ProjectRepo: personal projects are separate records.
import type { LessonV2 } from '../core/types';
import { loadLessonIntoWorkspace } from './lessonLauncher';
import { AUTOSAVE_DELAY_MS as ENGINE_DELAY, createAutosave, createReplaceGuard } from './autosave';
import { localRecovery, presentRecovery, recoveryOffer, type RecoveryApi } from './recovery';
import { clearSaveFailure, reportSaveFailure } from './saveNotices';
import { saveStatus } from './saveStatus';
import { getStorageMode, initStorage } from './storage/db';
import type { LessonWorkspaceDoc, LessonWorkspaceRepo } from './storage/types';
import { applyWorkspace, captureWorkspace, type WorkspaceSnapshot } from './workspaceSnapshot';

/** Debounce for autosave (design: within 2s). */
export const AUTOSAVE_DELAY_MS = ENGINE_DELAY;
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
  /** Crash-recovery copies of unsaved work (task 15.3). Absent: no recovery. */
  recovery?: RecoveryApi;
  /** False when saves only reach memory. Absent: durable. */
  durable?(): boolean;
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
  recovery: localRecovery,
  durable: () => getStorageMode() !== 'memory',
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
  type Target = { lessonId: string; contentVersion: number; step: number };
  let target: Target | null = null;
  /** Store changes made while the workspace is being replaced are not learner edits. */
  const guard = createReplaceGuard(deps.nowMs, QUIET_AFTER_LOAD_MS);
  const settledState = () => (deps.durable && !deps.durable() ? 'memory' : 'saved');

  const engine = createAutosave<{ doc: LessonWorkspaceDoc }>({
    capture() {
      if (!target) return null;
      const snap = deps.capture();
      return {
        doc: {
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
        },
      };
    },
    async write({ doc }, rev) {
      const repo = await deps.getRepo();
      await repo.put({ ...doc, savedRev: rev });
    },
    async readRevision({ doc }) {
      const repo = await deps.getRepo();
      return (await repo.get(doc.lessonId))?.savedRev ?? null;
    },
    journal: deps.recovery
      ? ({ doc }, rev) => {
          if (recoveryOffer.isPending('topic', doc.lessonId)) return;
          const snapshot = toSnapshot(doc);
          if (!snapshot) return;
          deps.recovery!.write({
            v: 1, kind: 'topic', id: doc.lessonId, rev, at: doc.savedAt,
            contentVersion: doc.contentVersion, step: doc.step, snapshot,
          });
        }
      : undefined,
    clearJournal: deps.recovery
      ? () => {
          if (target && !recoveryOffer.isPending('topic', target.lessonId)) deps.recovery!.clear('topic', target.lessonId);
        }
      : undefined,
    durable: deps.durable,
    onStatus: (s) => saveStatus.set(s),
    onFailure: (f) => reportSaveFailure(f, target?.lessonId),
    onSuccess: clearSaveFailure,
    delayMs: AUTOSAVE_DELAY_MS,
    nowMs: deps.nowMs,
    setTimer: deps.setTimer,
    clearTimer: deps.clearTimer,
  });

  function checkRecovery(lesson: LessonV2, opened: WorkspaceSnapshot): void {
    if (!deps.recovery) return;
    presentRecovery({
      api: deps.recovery,
      kind: 'topic',
      id: lesson.id,
      opened,
      apply: (e) => guard.run(async () => deps.apply(e.snapshot)),
      afterRestore: (e) => {
        // The copy is on the canvas; save it as the topic's workspace (this also removes the copy).
        target = { lessonId: lesson.id, contentVersion: lesson.contentVersion, step: e.step ?? 0 };
        engine.markDirty();
      },
    });
  }

  const api = {
    /** Note that the open topic changed. Saves after the debounce. */
    markDirty(lesson: Pick<LessonV2, 'id' | 'contentVersion'>, step: number): void {
      if (guard.active()) return;
      target = { lessonId: lesson.id, contentVersion: lesson.contentVersion, step };
      engine.markDirty();
    },
    /** Write pending changes now (pagehide, hidden tab, switching topic). */
    flush: (): Promise<void> => engine.flush(),
    /** Refresh the crash-safe copy of unsaved work (pagehide, hidden tab). */
    journalNow: (): void => engine.journalNow(),
    /** Drop pending changes without writing (the workspace is about to be replaced on purpose). */
    discardPending(): void {
      engine.discardPending();
    },
    hasPending: (): boolean => engine.hasPending(),
    /**
     * Put the topic on the canvas: the saved workspace when it matches this content version,
     * otherwise the starter. Resolves like loadLessonIntoWorkspace (false when superseded).
     */
    async load(lesson: LessonV2, isStale: () => boolean = () => false): Promise<boolean> {
      return guard.run(async () => {
        await engine.flush();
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
          saveStatus.set(settledState());
          checkRecovery(lesson, snap);
          return true;
        }
        saveStatus.reset();
        const ok = await deps.loadStarter(lesson);
        if (ok && !isStale()) checkRecovery(lesson, deps.capture());
        return ok;
      });
    },
    /** Forget the saved workspace and load the starter circuit and code. */
    async reset(lesson: LessonV2): Promise<boolean> {
      engine.discardPending();
      target = null;
      deps.recovery?.clear('topic', lesson.id);
      recoveryOffer.clearFor('topic', lesson.id);
      return guard.run(async () => {
        await engine.flush();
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