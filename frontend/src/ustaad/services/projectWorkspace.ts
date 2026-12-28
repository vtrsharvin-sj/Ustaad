// The open personal project (task 15.3). Loads a ProjectDoc onto the canvas, autosaves changes back to
// ProjectRepo, and offers crash recovery. It never reads or writes lesson workspaces, and applying a project
// detaches any saved Velxio project from the editor (applyWorkspace -> clearWorkspaceForStarter), so
// Velxio's own autosave cannot overwrite either.
//
// A project's `payload` has the shape of WorkspaceSnapshot (files, activeGroupId, components, wires,
// boards, activeBoardId), the same shape services/projectsStore.ts creates for new projects.
// A project made from a template (task 15.7) stores only `templateLessonId` until it is first opened: the
// topic loader then builds the circuit and the result is saved as the project's own circuit.
import { useSyncExternalStore } from 'react';
import { MAX_PROJECT_NAME } from '../core/projectList';
import { getLesson } from '../lessons';
import { createAutosave, createReplaceGuard, AUTOSAVE_DELAY_MS } from './autosave';
import { loadCompleteLessonCircuit } from './lessonLauncher';
import { isUnopenedTemplate } from './projectFile';
import { localRecovery, presentRecovery, recoveryOffer, stableStringify, type RecoveryApi } from './recovery';
import { clearSaveFailure, reportSaveFailure } from './saveNotices';
import { saveStatus } from './saveStatus';
import { getStorageMode, initStorage } from './storage/db';
import { updatePrefs } from './storage/prefs';
import type { ProjectDoc, ProjectRepo, WorkspacePayload } from './storage/types';
import { buildThumbnail, createThumbnailThrottle } from './thumbnail';
import { applyWorkspace, captureWorkspace, type WorkspaceSnapshot } from './workspaceSnapshot';

/** Changes this soon after a load are the loader settling, not edits. */
export const PROJECT_QUIET_AFTER_LOAD_MS = 600;
/** Board fields that describe a running session. They are rebuilt by Run and can be megabytes (firmware). */
const RUNTIME_BOARD_FIELDS = ['running', 'piBooted', 'engineMode', 'compiledProgram', 'serialOutput', 'serialLink', 'serialMonitorOpen'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function withoutRuntime(boards: unknown[]): unknown[] {
  return boards.map((b) => {
    if (!isObj(b)) return b;
    const copy = { ...b };
    for (const k of RUNTIME_BOARD_FIELDS) delete copy[k];
    return copy;
  });
}

/** What is stored for a project: the canvas without runtime state. */
export function captureForProject(): WorkspaceSnapshot {
  const snap = captureWorkspace();
  snap.boards = withoutRuntime(snap.boards);
  return snap;
}

const EMPTY_SKETCH = 'void setup() {\n  // put your setup code here, to run once:\n}\n\nvoid loop() {\n  // put your main code here, to run repeatedly:\n}\n';

/** True when the stored payload has the wrong shape (damaged data). Missing fields are not damage. */
export function isMalformedPayload(p: unknown): boolean {
  if (!isObj(p)) return true;
  if (p.files !== undefined && !isObj(p.files)) return true;
  return (['components', 'wires', 'boards'] as const).some((k) => p[k] !== undefined && !Array.isArray(p[k]));
}


/** Payload to snapshot. A payload with no boards opens as a blank Arduino Uno, like a new project. */
export function payloadToSnapshot(p: WorkspacePayload): WorkspaceSnapshot {
  const files = isObj(p.files) ? (p.files as WorkspaceSnapshot['files']) : {};
  const boards = Array.isArray(p.boards) ? p.boards : [];
  if (boards.length === 0) {
    return {
      files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: EMPTY_SKETCH }] },
      activeGroupId: 'group-arduino-uno',
      components: Array.isArray(p.components) ? p.components : [],
      wires: Array.isArray(p.wires) ? p.wires : [],
      boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 50, y: 50 }],
      activeBoardId: 'arduino-uno',
    };
  }
  return {
    files,
    activeGroupId: typeof p.activeGroupId === 'string' ? p.activeGroupId : '',
    components: Array.isArray(p.components) ? p.components : [],
    wires: Array.isArray(p.wires) ? p.wires : [],
    boards,
    activeBoardId: typeof p.activeBoardId === 'string' ? p.activeBoardId : null,
  };
}

/** The snapshot to store: runtime board state (compiled program, serial output) is dropped. */
export const snapshotToPayload = (s: WorkspaceSnapshot): WorkspacePayload => ({ ...s, boards: withoutRuntime(s.boards) });

export type ProjectSessionStatus = 'idle' | 'loading' | 'ready' | 'missing' | 'corrupt' | 'error';
export interface ProjectSessionState {
  status: ProjectSessionStatus;
  id: string | null;
  name: string;
}
export type RenameError = 'empty' | 'tooLong' | 'notOpen';

export interface ProjectWorkspaceDeps {
  getRepo(): Promise<ProjectRepo>;
  capture(): WorkspaceSnapshot;
  apply(snap: WorkspaceSnapshot): void;
  now(): string;
  nowMs(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  recovery?: RecoveryApi;
  durable?(): boolean;
  /** Thumbnail data URL for the payload being saved, or null/undefined to keep the old one. */
  thumbnail?(payload: WorkspacePayload): string | null | undefined;
  /** Builds a template's circuit on the canvas (task 15.7). Absent: templates open as a blank board. */
  loadTemplate?(lessonId: string): Promise<boolean>;
  onOpened?(id: string): void;
}

export const realProjectDeps: ProjectWorkspaceDeps = {
  getRepo: () => initStorage().then((r) => r.projects),
  capture: captureForProject,
  apply: applyWorkspace,
  now: () => new Date().toISOString(),
  nowMs: () => Date.now(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  recovery: localRecovery,
  durable: () => getStorageMode() !== 'memory',
  thumbnail: buildThumbnail,
  loadTemplate: async (lessonId) => {
    const lesson = getLesson(lessonId);
    return lesson ? loadCompleteLessonCircuit(lesson) : false;
  },
  onOpened: (id) => {
    updatePrefs({ lastProjectId: id });
  },
};

export function createProjectWorkspace(deps: ProjectWorkspaceDeps) {
  let state: ProjectSessionState = { status: 'idle', id: null, name: '' };
  const listeners = new Set<() => void>();
  const setState = (next: Partial<ProjectSessionState>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };
  let meta: { id: string; name: string; board: string; createdAt: string } | null = null;
  let ticket = 0;
  const guard = createReplaceGuard(deps.nowMs, PROJECT_QUIET_AFTER_LOAD_MS);
  const thumbs = createThumbnailThrottle(deps.nowMs);

  /** Name and canvas as storage holds them, in a stable form. Changes that leave this equal are not saved. */
  let baseline: string | null = null;
  const fingerprint = (name: string, payload: WorkspacePayload) => stableStringify({ name, payload });

  const engine = createAutosave<{ doc: ProjectDoc }>({
    isUnchanged: ({ doc }) => baseline !== null && fingerprint(doc.name, doc.payload) === baseline,
    capture() {
      if (!meta) return null;
      const snap = deps.capture();
      const boards = snap.boards.filter(isObj);
      const active = boards.find((b) => b.id === snap.activeBoardId) ?? boards[0];
      return {
        doc: {
          id: meta.id,
          name: meta.name,
          board: typeof active?.boardKind === 'string' ? active.boardKind : meta.board,
          createdAt: meta.createdAt,
          updatedAt: deps.now(),
          payload: snapshotToPayload(snap),
        },
      };
    },
    async write({ doc }, rev) {
      const repo = await deps.getRepo();
      const existing = await repo.get(doc.id);
      let thumbnail = existing?.thumbnail;
      if (deps.thumbnail) {
        try {
          thumbnail = thumbs.next(() => deps.thumbnail!(doc.payload) ?? null, thumbnail) ?? thumbnail;
        } catch {
          /* a thumbnail is optional */
        }
      }
      // Fields of the stored record that this session does not manage are kept; templateLessonId is dropped
      // because the payload is now the project's own circuit.
      const next: ProjectDoc = { ...(existing ?? {}), ...doc, ...(thumbnail ? { thumbnail } : {}), savedRev: rev };
      await repo.put(next);
      if (meta && meta.id === doc.id) baseline = fingerprint(doc.name, doc.payload);
    },
    async readRevision({ doc }) {
      const repo = await deps.getRepo();
      return (await repo.get(doc.id))?.savedRev ?? null;
    },
    journal: deps.recovery
      ? ({ doc }, rev) => {
          if (recoveryOffer.isPending('project', doc.id)) return;
          deps.recovery!.write({ v: 1, kind: 'project', id: doc.id, rev, at: doc.updatedAt, snapshot: doc.payload as unknown as WorkspaceSnapshot });
        }
      : undefined,
    clearJournal: deps.recovery
      ? () => {
          if (meta && !recoveryOffer.isPending('project', meta.id)) deps.recovery!.clear('project', meta.id);
        }
      : undefined,
    durable: deps.durable,
    onStatus: (s) => saveStatus.set(s),
    onFailure: (f) => reportSaveFailure(f, meta?.name),
    onSuccess: clearSaveFailure,
    delayMs: AUTOSAVE_DELAY_MS,
    nowMs: deps.nowMs,
    setTimer: deps.setTimer,
    clearTimer: deps.clearTimer,
  });

  const api = {
    getState: (): ProjectSessionState => state,
    subscribe(fn: () => void): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    /** Load the project onto the canvas. Resolves with the final status ('idle' when a newer open took over). */
    async open(id: string): Promise<ProjectSessionStatus> {
      const mine = ++ticket;
      await engine.flush(); // a previously open project is saved first, under its own record
      meta = null;
      saveStatus.reset();
      thumbs.reset();
      setState({ status: 'loading', id, name: '' });
      let doc: ProjectDoc | undefined;
      try {
        doc = await (await deps.getRepo()).get(id);
      } catch {
        if (mine === ticket) setState({ status: 'error' });
        return 'error';
      }
      if (mine !== ticket) return 'idle';
      if (!doc) {
        setState({ status: 'missing' });
        return 'missing';
      }
      if (isMalformedPayload(doc.payload)) {
        setState({ status: 'corrupt', name: doc.name });
        return 'corrupt';
      }
      const template = isUnopenedTemplate(doc.payload) && deps.loadTemplate ? String(doc.payload.templateLessonId) : null;
      const snap = payloadToSnapshot(doc.payload);
      try {
        const ok = await guard.run(async () => {
          if (template) return deps.loadTemplate!(template);
          deps.apply(snap);
          return true;
        });
        if (!ok) throw new Error('template could not be loaded');
      } catch {
        if (mine === ticket) setState({ status: 'error' });
        return 'error';
      }
      if (mine !== ticket) return 'idle';
      meta = { id: doc.id, name: doc.name, board: doc.board, createdAt: doc.createdAt };
      // What the loader put on the canvas (with the simulator's defaults filled in) counts as the stored state.
      baseline = template ? null : fingerprint(doc.name, snapshotToPayload(deps.capture()));
      setState({ status: 'ready', name: doc.name });
      deps.onOpened?.(id);
      if (template) {
        // The template's circuit is on the canvas now: save it as this project's own circuit.
        engine.markDirty();
        return 'ready';
      }
      saveStatus.set(deps.durable && !deps.durable() ? 'memory' : 'saved');
      if (deps.recovery) {
        presentRecovery({
          api: deps.recovery,
          kind: 'project',
          id,
          opened: snap,
          apply: (e) => guard.run(async () => deps.apply(e.snapshot)),
          // The copy is on the canvas; save it as the project (this also removes the copy).
          afterRestore: () => engine.markDirty(),
        });
      }
      return 'ready';
    },
    /** A learner edit. Ignored while the project is loading or just loaded. */
    markDirty(): void {
      if (!meta || guard.active()) return;
      engine.markDirty();
    },
    flush: (): Promise<void> => engine.flush(),
    journalNow: (): void => engine.journalNow(),
    hasPending: (): boolean => engine.hasPending(),
    /** Rename the open project. The new name is saved like any other change. */
    rename(raw: string): RenameError | null {
      if (!meta) return 'notOpen';
      const name = raw.trim();
      if (!name) return 'empty';
      if (Array.from(name).length > MAX_PROJECT_NAME) return 'tooLong';
      if (name === meta.name) return null;
      meta = { ...meta, name };
      setState({ name });
      engine.markDirty();
      return null;
    },
    /** Leave the project: save it and release the canvas association. */
    async close(): Promise<void> {
      ticket++;
      await engine.flush();
      if (meta) recoveryOffer.clearFor('project', meta.id);
      meta = null;
      baseline = null;
      setState({ status: 'idle', id: null, name: '' });
    },
  };
  return api;
}

export type ProjectWorkspace = ReturnType<typeof createProjectWorkspace>;
export const projectWorkspace = createProjectWorkspace(realProjectDeps);

export function useProjectSession(): ProjectSessionState {
  return useSyncExternalStore(projectWorkspace.subscribe, projectWorkspace.getState, projectWorkspace.getState);
}
