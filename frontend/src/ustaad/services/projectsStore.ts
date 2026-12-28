// Shared store for the My Projects page. One list per Repos instance, loaded once at a time
// (concurrent callers share the same in-flight request), and every change goes through ProjectRepo.
import { MAX_PROJECT_NAME, uniqueName } from '../core/projectList';
import { initStorage } from './storage/db';
import type { ProjectDoc, ProjectRepo, Repos, WorkspacePayload } from './storage/types';

export interface ProjectsState {
  status: 'loading' | 'ready' | 'error';
  projects: readonly ProjectDoc[];
  error: string | null;
}

const EMPTY_SKETCH = 'void setup() {\n  // put your setup code here, to run once:\n}\n\nvoid loop() {\n  // put your main code here, to run repeatedly:\n}\n';

/** An empty canvas with one Arduino Uno and a blank sketch (same shape as workspaceSnapshot's WorkspaceSnapshot). */
export function createEmptyUnoPayload(): WorkspacePayload {
  return {
    files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: EMPTY_SKETCH }] },
    activeGroupId: 'group-arduino-uno',
    components: [],
    wires: [],
    boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 50, y: 50 }],
    activeBoardId: 'arduino-uno',
  };
}

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

let state: ProjectsState = { status: 'loading', projects: [], error: null };
let repos: Repos | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<ProjectsState>): void {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function repo(): Promise<ProjectRepo> {
  const r = await initStorage();
  if (r !== repos) {
    // A different repository (tests, or storage fell back to memory): drop the old list.
    repos = r;
    state = { status: 'loading', projects: [], error: null };
  }
  return r.projects;
}

export const projectsStore = {
  getSnapshot: (): ProjectsState => state,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },

  /** Reads the list from the repository. Calls made while a load is running share it. */
  load(): Promise<void> {
    if (inflight) return inflight;
    // Only the first load shows the skeleton; a refresh keeps the list on screen.
    if (state.status === 'error') set({ status: 'loading', error: null });
    inflight = (async () => {
      try {
        const r = await repo();
        const list = await r.list();
        set({ status: 'ready', projects: list, error: null });
      } catch (e) {
        set({ status: 'error', error: errText(e) });
      }
    })().finally(() => {
      inflight = null;
    });
    return inflight;
  },

  /** Creates a project and returns it. `payload` defaults to an empty Arduino Uno canvas. */
  async create(input: { name: string; board?: string; payload?: WorkspacePayload; thumbnail?: string }): Promise<ProjectDoc> {
    const r = await repo();
    const now = new Date().toISOString();
    const doc: ProjectDoc = {
      id: newId(),
      name: uniqueName(input.name, state.projects.map((p) => p.name)),
      board: input.board ?? 'arduino-uno',
      createdAt: now,
      updatedAt: now,
      ...(input.thumbnail ? { thumbnail: input.thumbnail } : {}),
      payload: input.payload ?? createEmptyUnoPayload(),
    };
    await r.put(doc);
    set({ projects: [...state.projects, doc] });
    return doc;
  },

  async rename(id: string, name: string): Promise<ProjectDoc | undefined> {
    const r = await repo();
    // Re-read so a rename never overwrites a newer autosave of the project body.
    const current = await r.get(id);
    if (!current) {
      set({ projects: state.projects.filter((p) => p.id !== id) });
      return undefined;
    }
    const doc: ProjectDoc = { ...current, name: name.trim(), updatedAt: new Date().toISOString() };
    await r.put(doc);
    set({ projects: state.projects.map((p) => (p.id === id ? doc : p)) });
    return doc;
  },

  /** Copy with a new id and the name `<suffix>` appended ("Blink copy", "Blink copy 2"...). */
  async duplicate(id: string, suffix: string): Promise<ProjectDoc | undefined> {
    const r = await repo();
    const source = await r.get(id);
    if (!source) return undefined;
    const now = new Date().toISOString();
    const doc: ProjectDoc = {
      ...clone(source),
      id: newId(),
      // Shorten the original so the suffix always survives the 60 character limit.
      name: uniqueName(
        `${Array.from(source.name).slice(0, Math.max(1, MAX_PROJECT_NAME - suffix.length - 3)).join('')}${suffix}`,
        state.projects.map((p) => p.name),
      ),
      createdAt: now,
      updatedAt: now,
    };
    await r.put(doc);
    set({ projects: [...state.projects, doc] });
    return doc;
  },

  async remove(id: string): Promise<void> {
    const r = await repo();
    await r.delete(id);
    set({ projects: state.projects.filter((p) => p.id !== id) });
  },
};

/** Test helper. */
export function resetProjectsStoreForTests(): void {
  state = { status: 'loading', projects: [], error: null };
  repos = null;
  inflight = null;
}
