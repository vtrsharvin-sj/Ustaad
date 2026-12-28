// Progress export and import (requirements 18.8, 18.9).
//
// File format: { app: 'ustaad', kind: 'progress', schema: 2, exportedAt, data: ProgressDoc }.
// Parsing never throws: every failure is returned as a typed error so the UI can explain it and
// the stored progress stays untouched. Applying a file is a separate, explicit step.
import { z } from 'zod';
import { xp, completedLessonIds } from '../core/progression';
import { LESSONS } from '../lessons';
import type { ProgressDoc } from './storage/types';

export const PROGRESS_FILE_SCHEMA = 2;
/** Largest accepted file. A learner who completed everything has a document of a few hundred KB. */
export const MAX_PROGRESS_FILE_BYTES = 2 * 1024 * 1024;
const MAX_EVENTS = 20_000;

const isoish = z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s)), 'not a date');
const stepKey = z.string().max(40).regex(/^[\w-]+#\d{1,3}$/);

const eventSchema = z.discriminatedUnion('k', [
  z.object({ k: z.literal('step'), key: stepKey, at: isoish, assisted: z.boolean() }),
  z.object({ k: z.literal('quiz'), key: stepKey, at: isoish }),
  z.object({ k: z.literal('lesson'), key: z.string().min(1).max(40), at: isoish, imported: z.literal(true).optional() }),
]);

export const progressDocSchema = z.object({
  schema: z.literal(2),
  events: z.array(eventSchema).max(MAX_EVENTS),
  unlockedLevels: z.array(z.number().int().min(1).max(5)).max(5),
  profile: z.object({
    displayName: z.string().max(60).optional(),
    experience: z.enum(['beginner', 'some', 'programmer']),
    preference: z.enum(['text', 'voice', 'hands-on']),
  }),
  onboardedAt: isoish.optional(),
  weeklyGoal: z.number().int().min(1).max(50),
});

export interface ProgressFile {
  app: 'ustaad';
  kind: 'progress';
  schema: 2;
  exportedAt: string;
  data: ProgressDoc;
}

export type ProgressFileErrorCode = 'tooLarge' | 'notJson' | 'wrongKind' | 'wrongSchema' | 'invalid';
export type ParseResult =
  | { ok: true; file: ProgressFile }
  | { ok: false; code: ProgressFileErrorCode; detail?: string };

export function buildProgressFile(doc: ProgressDoc, now: Date = new Date()): ProgressFile {
  return { app: 'ustaad', kind: 'progress', schema: PROGRESS_FILE_SCHEMA, exportedAt: now.toISOString(), data: doc };
}

export function serializeProgressFile(file: ProgressFile): string {
  return JSON.stringify(file, null, 2);
}

/** `ustaad-progress-2025-01-31.json` */
export function progressFileName(now: Date = new Date()): string {
  return `ustaad-progress-${now.toISOString().slice(0, 10)}.json`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Validate the text of a progress file. Never throws and never touches storage. */
export function parseProgressFile(text: unknown): ParseResult {
  try {
    if (typeof text !== 'string') return { ok: false, code: 'notJson' };
    if (text.length > MAX_PROGRESS_FILE_BYTES) return { ok: false, code: 'tooLarge' };
    let raw: unknown;
    try {
      raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
    } catch {
      return { ok: false, code: 'notJson' };
    }
    if (!isObj(raw) || raw.app !== 'ustaad' || raw.kind !== 'progress') return { ok: false, code: 'wrongKind' };
    if (raw.schema !== PROGRESS_FILE_SCHEMA) return { ok: false, code: 'wrongSchema', detail: String(raw.schema) };
    const data = progressDocSchema.safeParse(raw.data);
    if (!data.success) {
      const issue = data.error.issues[0];
      return { ok: false, code: 'invalid', detail: issue ? `${issue.path.join('.')}: ${issue.message}` : undefined };
    }
    const exportedAt = typeof raw.exportedAt === 'string' && raw.exportedAt.length <= 40 ? raw.exportedAt : '';
    return { ok: true, file: { app: 'ustaad', kind: 'progress', schema: 2, exportedAt, data: data.data as ProgressDoc } };
  } catch (e) {
    return { ok: false, code: 'invalid', detail: e instanceof Error ? e.message : undefined };
  }
}

export interface ProgressSummary {
  /** Completed topics. */
  topics: number;
  xp: number;
  /** Unlocked modules (1 to 5). */
  modules: number;
}

export function summarizeProgress(doc: ProgressDoc): ProgressSummary {
  const known = new Set(LESSONS.map((l) => l.id));
  let topics = 0;
  for (const id of completedLessonIds(doc)) if (known.has(id)) topics += 1;
  return { topics, xp: xp(doc), modules: new Set([1, ...doc.unlockedLevels]).size };
}

export interface ImportComparison {
  before: ProgressSummary;
  after: ProgressSummary;
  /** True when applying the file would lower XP or completed topics. The UI warns and never does this silently. */
  lowers: boolean;
}

export function compareImport(current: ProgressDoc, incoming: ProgressDoc): ImportComparison {
  const before = summarizeProgress(current);
  const after = summarizeProgress(incoming);
  return { before, after, lowers: after.xp < before.xp || after.topics < before.topics };
}
