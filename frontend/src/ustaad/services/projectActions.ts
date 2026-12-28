// Registry of optional project features. The My Projects page renders a menu item or template row
// only when something has registered for it, so no control is ever a dead end.
//
//   registerProjectAction('export', (project) => ...)   task 15.5 (services/projectFile.ts)
//   registerProjectTemplates([...])                      task 15.7 (projects/templates.ts)
import type { ProjectDoc, WorkspacePayload } from './storage/types';

export type ProjectActionId = 'export';
export type ProjectActionHandler = (project: ProjectDoc) => void | Promise<void>;

export interface ProjectTemplateEntry {
  id: string;
  /** Already localised display name. */
  name: string;
  description?: string;
  board: string;
  /** Builds a fresh payload for a new project. */
  createPayload: () => WorkspacePayload;
}

const actions = new Map<ProjectActionId, ProjectActionHandler>();
let templates: readonly ProjectTemplateEntry[] = [];
let version = 0;
const listeners = new Set<() => void>();
const bump = () => {
  version += 1;
  listeners.forEach((l) => l());
};

/** Registers (or replaces) a handler. Returns an unregister function. */
export function registerProjectAction(id: ProjectActionId, handler: ProjectActionHandler): () => void {
  actions.set(id, handler);
  bump();
  return () => {
    if (actions.get(id) === handler) {
      actions.delete(id);
      bump();
    }
  };
}
export const getProjectAction = (id: ProjectActionId): ProjectActionHandler | undefined => actions.get(id);

export function registerProjectTemplates(list: readonly ProjectTemplateEntry[]): () => void {
  templates = list;
  bump();
  return () => {
    if (templates === list) {
      templates = [];
      bump();
    }
  };
}
export interface ProjectImporter {
  /** Value for the file input's `accept` attribute, for example ".vlx". */
  accept: string;
  /** Reads the file and stores a new project. Throws with a readable message on a bad file. */
  importFile: (file: File) => Promise<void>;
}
let importer: ProjectImporter | null = null;
export function registerProjectImporter(i: ProjectImporter): () => void {
  importer = i;
  bump();
  return () => {
    if (importer === i) {
      importer = null;
      bump();
    }
  };
}
export const getProjectImporter = (): ProjectImporter | null => importer;

export const getProjectTemplates = (): readonly ProjectTemplateEntry[] => templates;

/** For useSyncExternalStore: changes whenever something registers or unregisters. */
export const subscribeProjectActions = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const projectActionsVersion = (): number => version;
