// Full backup bundle: progress, personal projects and topic workspaces in one file.
//
// { app: 'ustaad', kind: 'ustaad-backup', schema: 1, exportedAt, progress, projects, lessonWorkspaces }
// Parsing never throws. Restoring keeps data that is not in the file: progress is replaced (after
// the caller confirms), projects and topic workspaces are added or overwritten by id.
import { z } from 'zod';
import { LESSONS } from '../lessons';
import { progressDocSchema, summarizeProgress, type ProgressSummary } from './progressFile';
import type { LessonWorkspaceDoc, ProgressDoc, ProjectDoc, Repos } from './storage/types';

export const BACKUP_SCHEMA = 1;
export const MAX_BACKUP_FILE_BYTES = 60 * 1024 * 1024;
const MAX_PROJECTS = 500;

const isoish = z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s)), 'not a date');
const payload = z.record(z.string(), z.unknown());

const projectSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().max(200),
  board: z.string().max(60),
  createdAt: isoish,
  updatedAt: isoish,
  thumbnail: z.string().max(200_000).optional(),
  payload,
});

const workspaceSchema = z.object({
  lessonId: z.string().regex(/^l\d{1,2}$/),
  contentVersion: z.number().int().min(0).max(1000),
  step: z.number().int().min(0).max(200),
  files: z.unknown(),
  components: z.array(z.unknown()),
  wires: z.array(z.unknown()),
  boards: z.array(z.unknown()),
  activeGroupId: z.string().max(100).optional(),
  activeBoardId: z.string().max(100).nullable().optional(),
  savedAt: isoish,
});

export interface BackupFile {
  app: 'ustaad';
  kind: 'ustaad-backup';
  schema: 1;
  exportedAt: string;
  progress: ProgressDoc;
  projects: ProjectDoc[];
  lessonWorkspaces: LessonWorkspaceDoc[];
}

export type BackupErrorCode = 'tooLarge' | 'notJson' | 'wrongKind' | 'wrongSchema' | 'invalid';
export type BackupParseResult = { ok: true; file: BackupFile } | { ok: false; code: BackupErrorCode; detail?: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Read everything from the repositories into a bundle. */
export async function buildBackup(repos: Repos, progress: ProgressDoc, now: Date = new Date()): Promise<BackupFile> {
  const projects = await repos.projects.list();
  const spaces: LessonWorkspaceDoc[] = [];
  for (const l of LESSONS) {
    const w = await repos.lessonWorkspaces.get(l.id);
    if (w) spaces.push(w);
  }
  return {
    app: 'ustaad',
    kind: 'ustaad-backup',
    schema: BACKUP_SCHEMA,
    exportedAt: now.toISOString(),
    progress,
    projects,
    lessonWorkspaces: spaces,
  };
}

export const backupFileName = (now: Date = new Date()): string => `ustaad-backup-${now.toISOString().slice(0, 10)}.json`;

export function parseBackupFile(text: unknown): BackupParseResult {
  try {
    if (typeof text !== 'string') return { ok: false, code: 'notJson' };
    if (text.length > MAX_BACKUP_FILE_BYTES) return { ok: false, code: 'tooLarge' };
    let raw: unknown;
    try {
      raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
    } catch {
      return { ok: false, code: 'notJson' };
    }
    if (!isObj(raw) || raw.app !== 'ustaad' || raw.kind !== 'ustaad-backup') return { ok: false, code: 'wrongKind' };
    if (raw.schema !== BACKUP_SCHEMA) return { ok: false, code: 'wrongSchema', detail: String(raw.schema) };
    const parsed = z
      .object({
        exportedAt: z.string().max(40).optional(),
        progress: progressDocSchema,
        projects: z.array(projectSchema).max(MAX_PROJECTS),
        lessonWorkspaces: z.array(workspaceSchema).max(LESSONS.length).default([]),
      })
      .safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, code: 'invalid', detail: issue ? `${issue.path.join('.')}: ${issue.message}` : undefined };
    }
    const d = parsed.data;
    return {
      ok: true,
      file: {
        app: 'ustaad',
        kind: 'ustaad-backup',
        schema: 1,
        exportedAt: d.exportedAt ?? '',
        progress: d.progress as ProgressDoc,
        projects: d.projects as ProjectDoc[],
        lessonWorkspaces: d.lessonWorkspaces as LessonWorkspaceDoc[],
      },
    };
  } catch (e) {
    return { ok: false, code: 'invalid', detail: e instanceof Error ? e.message : undefined };
  }
}

export interface BackupSummary extends ProgressSummary {
  projects: number;
  workspaces: number;
}

export function summarizeBackup(file: BackupFile): BackupSummary {
  return { ...summarizeProgress(file.progress), projects: file.projects.length, workspaces: file.lessonWorkspaces.length };
}

/**
 * Write projects and topic workspaces into the repositories (by id, never deleting anything else).
 * The caller replaces progress separately, after the confirmation.
 */
export async function restoreBackupData(repos: Repos, file: BackupFile): Promise<void> {
  for (const p of file.projects) await repos.projects.put(p);
  for (const w of file.lessonWorkspaces) await repos.lessonWorkspaces.put(w);
}
