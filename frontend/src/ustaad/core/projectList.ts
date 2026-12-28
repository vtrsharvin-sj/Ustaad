// Pure helpers for the My Projects list: search, board filter, sort and name rules.
// No React, DOM or storage imports (design: Layering rules).
import type { ProjectDoc } from '../services/storage/types';

export type ProjectSort = 'updated' | 'name' | 'created';
export const PROJECT_SORTS: readonly ProjectSort[] = ['updated', 'name', 'created'];
export const MAX_PROJECT_NAME = 60;
export const ALL_BOARDS = 'all';

export interface ProjectQuery {
  /** Case-insensitive substring of the project name. Blank matches everything. */
  query?: string;
  /** Board kind, or ALL_BOARDS / undefined for every board. */
  board?: string;
}

/** Projects whose name contains the query (case-insensitive) and whose board matches. Order is kept. */
export function filterProjects(projects: readonly ProjectDoc[], q: ProjectQuery): ProjectDoc[] {
  const needle = (q.query ?? '').trim().toLocaleLowerCase();
  const board = q.board && q.board !== ALL_BOARDS ? q.board : null;
  return projects.filter(
    (p) => (!board || p.board === board) && (!needle || p.name.toLocaleLowerCase().includes(needle)),
  );
}

const time = (iso: string): number => {
  const n = Date.parse(iso);
  return Number.isNaN(n) ? 0 : n;
};

/** New array. Last edited and Created are newest first, Name is A to Z. Ties fall back to the id so the order is stable. */
export function sortProjects(projects: readonly ProjectDoc[], sort: ProjectSort, lng = 'en'): ProjectDoc[] {
  const byId = (a: ProjectDoc, b: ProjectDoc) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const out = [...projects];
  if (sort === 'name') {
    const collator = new Intl.Collator(lng, { sensitivity: 'base', numeric: true });
    out.sort((a, b) => collator.compare(a.name, b.name) || byId(a, b));
  } else {
    const key = sort === 'created' ? 'createdAt' : 'updatedAt';
    out.sort((a, b) => time(b[key]) - time(a[key]) || byId(a, b));
  }
  return out;
}

/** Distinct boards in use, sorted, for the board filter. */
export function boardsInUse(projects: readonly ProjectDoc[]): string[] {
  return [...new Set(projects.map((p) => p.board))].sort();
}

export type NameError = 'empty' | 'tooLong' | 'duplicate';

/**
 * Rules for a project name: not blank, at most 60 characters, and not already used by another project
 * (case-insensitive). `others` must not include the project being renamed.
 */
export function validateProjectName(name: string, others: readonly string[]): NameError | null {
  const trimmed = name.trim();
  if (!trimmed) return 'empty';
  if (Array.from(trimmed).length > MAX_PROJECT_NAME) return 'tooLong';
  const lower = trimmed.toLocaleLowerCase();
  if (others.some((o) => o.trim().toLocaleLowerCase() === lower)) return 'duplicate';
  return null;
}

const clip = (s: string, max: number): string => Array.from(s).slice(0, max).join('');

/** `base`, or `base 2`, `base 3`... the first that no existing name uses. Always within the length limit. */
export function uniqueName(base: string, existing: readonly string[]): string {
  const used = new Set(existing.map((n) => n.trim().toLocaleLowerCase()));
  const root = clip(base.trim(), MAX_PROJECT_NAME);
  if (!used.has(root.toLocaleLowerCase())) return root;
  for (let i = 2; ; i += 1) {
    const suffix = ` ${i}`;
    const candidate = clip(root, MAX_PROJECT_NAME - suffix.length) + suffix;
    if (!used.has(candidate.toLocaleLowerCase())) return candidate;
  }
}
