// Storage types (design: Data Models > Storage schema).
// Kept here, not in core/types.ts, so the storage layer has no dependency on lesson modules.

export type ProgressEvent =
  // Matching steps from separate devices count once for XP but retain both study dates.
  | { k: 'step'; key: `${string}#${number}`; at: string; assisted: boolean; otherStudyTimes?: string[] }
  | { k: 'quiz'; key: `${string}#${number}`; at: string }
  // `imported` marks events created by a migration (real completion date unknown).
  | { k: 'lesson'; key: string; at: string; imported?: true };

export interface ProgressProfile {
  displayName?: string;
  experience: 'beginner' | 'some' | 'programmer';
  preference: 'text' | 'voice' | 'hands-on';
}

export interface ProgressDoc {
  schema: 2;
  events: ProgressEvent[];
  unlockedLevels: number[];
  profile: ProgressProfile;
  onboardedAt?: string;
  weeklyGoal: number;
}

/** Same shape family as utils/projectPayload.ts / vlxFile.ts; opaque to the storage layer. */
export interface WorkspacePayload {
  files?: unknown;
  components?: unknown[];
  wires?: unknown[];
  boards?: unknown[];
  [extra: string]: unknown;
}

export interface ProjectDoc {
  id: string;
  name: string;
  board: string;
  createdAt: string;
  updatedAt: string;
  thumbnail?: string;
  /** Revision of the last verified autosave (monotonic, ms-based). Absent on documents saved before 15.3. */
  savedRev?: number;
  payload: WorkspacePayload;
}

export interface LessonWorkspaceDoc {
  lessonId: string;
  contentVersion: number;
  step: number;
  files: unknown;
  components: unknown[];
  wires: unknown[];
  boards: unknown[];
  /** Editor file group shown when saved (added in 7.7; absent in older documents). */
  activeGroupId?: string;
  /** Board shown on the canvas when saved. */
  activeBoardId?: string | null;
  /** Revision of the last verified autosave (see ProjectDoc.savedRev). */
  savedRev?: number;
  savedAt: string;
}

export interface TranslationEntry {
  text: string;
  savedAt: string;
}

export type StorageMode = 'indexeddb' | 'memory';

export interface ProgressRepo {
  /** Returns null when nothing is stored. */
  get(): Promise<ProgressDoc | null>;
  put(doc: ProgressDoc): Promise<void>;
  /** Copy a raw (possibly pre-migration) document into the `backups` store. */
  putBackup(key: string, raw: unknown): Promise<void>;
  listBackupKeys(): Promise<string[]>;
  getBackup(key: string): Promise<unknown | undefined>;
}

export interface ProjectRepo {
  list(): Promise<ProjectDoc[]>;
  get(id: string): Promise<ProjectDoc | undefined>;
  put(doc: ProjectDoc): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface LessonWorkspaceRepo {
  get(lessonId: string): Promise<LessonWorkspaceDoc | undefined>;
  put(doc: LessonWorkspaceDoc): Promise<void>;
  delete(lessonId: string): Promise<void>;
}

export interface CacheRepo {
  get(key: string): Promise<TranslationEntry | undefined>;
  put(key: string, text: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Repos {
  mode: StorageMode;
  progress: ProgressRepo;
  projects: ProjectRepo;
  lessonWorkspaces: LessonWorkspaceRepo;
  cache: CacheRepo;
}

/** Translation cache key (design: Storage schema). */
export function translationKey(
  lessonId: string,
  step: number,
  field: string,
  lang: string,
  contentVersion: number,
): string {
  // Free-text parts are escaped so that ':' inside an id can never shift the field boundaries.
  const e = encodeURIComponent;
  return `${e(lessonId)}:${step}:${e(field)}:${e(lang)}:v${contentVersion}`;
}
