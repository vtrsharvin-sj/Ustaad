// Project import and export in Velxio's .vlx format (task 15.5), wrapping utils/vlxFile.ts.
//
// A project's payload has the WorkspaceSnapshot shape (files, activeGroupId, components, wires, boards,
// activeBoardId). Export writes a standard `velxio-project` v1 file that Velxio's /editor import opens.
// The editor file group shown last travels as an extra `activeGroupId` field, which Velxio ignores.
// Import validates the file with Velxio's own validator and creates a new project; it never overwrites one.
import { parseVlxFile, VlxParseError, type VlxPayload } from '../../utils/vlxFile';
import { ustaadI18n } from '../i18n/instance';
import { downloadTextFile } from './dataTools';
import { registerProjectAction, registerProjectImporter } from './projectActions';
import { projectsStore } from './projectsStore';
import type { ProjectDoc, WorkspacePayload } from './storage/types';
import { buildThumbnail } from './thumbnail';

/** Largest accepted .vlx file. Projects are text; 10 MB leaves room for SD-card files. */
export const MAX_VLX_BYTES = 10 * 1024 * 1024;

/** Board fields Velxio's .vlx writer keeps (runtime state such as compiled programs is dropped). */
const VLX_BOARD_FIELDS = [
  'id', 'name', 'boardKind', 'x', 'y', 'rotation', 'seatedOn', 'scale', 'activeFileGroupId',
  'languageMode', 'serialBaudRate', 'sdFiles', 'libraries',
] as const;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export type VlxWithUstaad = VlxPayload & { activeGroupId?: string };

function vlxBoard(b: unknown): VlxPayload['boards'][number] | null {
  if (!isObj(b) || typeof b.id !== 'string' || typeof b.boardKind !== 'string') return null;
  const out: Record<string, unknown> = {};
  for (const k of VLX_BOARD_FIELDS) if (b[k] !== undefined) out[k] = clone(b[k]);
  if (typeof out.activeFileGroupId !== 'string') out.activeFileGroupId = `group-${b.id}`;
  if (typeof out.x !== 'number') out.x = 0;
  if (typeof out.y !== 'number') out.y = 0;
  return out as unknown as VlxPayload['boards'][number];
}

/** True when the payload is a template that has not been opened yet (no board on it). */
export const isUnopenedTemplate = (p: WorkspacePayload): boolean =>
  typeof p.templateLessonId === 'string' && (!Array.isArray(p.boards) || p.boards.length === 0);

/** Convert a project payload to a .vlx document. */
export function payloadToVlx(payload: WorkspacePayload, name?: string, now: Date = new Date()): VlxWithUstaad {
  const files = isObj(payload.files) ? payload.files : {};
  const fileGroups: VlxPayload['fileGroups'] = {};
  for (const [gid, list] of Object.entries(files)) {
    if (!Array.isArray(list)) continue;
    fileGroups[gid] = list.filter(isObj).map((f) => ({ name: String(f.name ?? ''), content: String(f.content ?? '') }));
  }
  const out: VlxWithUstaad = {
    format: 'velxio-project',
    version: 1,
    exportedAt: now.toISOString(),
    ...(name ? { name } : {}),
    boards: (Array.isArray(payload.boards) ? payload.boards : []).map(vlxBoard).filter((b): b is NonNullable<typeof b> => !!b),
    fileGroups,
    ...(isObj(payload.folderGroups) ? { folderGroups: clone(payload.folderGroups) as VlxPayload['folderGroups'] } : {}),
    components: clone(Array.isArray(payload.components) ? payload.components : []) as VlxPayload['components'],
    wires: clone(Array.isArray(payload.wires) ? payload.wires : []) as VlxPayload['wires'],
    activeBoardId: typeof payload.activeBoardId === 'string' ? payload.activeBoardId : null,
  };
  if (typeof payload.activeGroupId === 'string' && payload.activeGroupId) out.activeGroupId = payload.activeGroupId;
  return out;
}

/** Convert a validated .vlx document back to a project payload. */
export function vlxToPayload(vlx: VlxWithUstaad): WorkspacePayload {
  const boards = clone(vlx.boards);
  const active = boards.find((b) => b.id === vlx.activeBoardId) ?? boards[0];
  const groups = Object.keys(vlx.fileGroups);
  const activeGroupId =
    typeof vlx.activeGroupId === 'string' && vlx.fileGroups[vlx.activeGroupId]
      ? vlx.activeGroupId
      : active && vlx.fileGroups[active.activeFileGroupId]
        ? active.activeFileGroupId
        : (groups[0] ?? '');
  return {
    files: clone(vlx.fileGroups),
    activeGroupId,
    components: clone(vlx.components) as unknown[],
    wires: clone(vlx.wires) as unknown[],
    boards: boards as unknown[],
    activeBoardId: vlx.activeBoardId ?? null,
    ...(vlx.folderGroups ? { folderGroups: clone(vlx.folderGroups) } : {}),
  };
}

export const serializeVlx = (vlx: VlxWithUstaad): string => JSON.stringify(vlx, null, 2);

/** Same rule as Velxio's writer: letters, digits, dot, dash and underscore. */
export function vlxFileName(name: string): string {
  const cleaned = name.trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return `${cleaned || 'ustaad-project'}.vlx`;
}

/** Board kind of the active board (what the project card shows). */
export function boardOfPayload(p: WorkspacePayload): string {
  const boards = (Array.isArray(p.boards) ? p.boards : []).filter(isObj);
  const active = boards.find((b) => b.id === p.activeBoardId) ?? boards[0];
  return typeof active?.boardKind === 'string' ? active.boardKind : 'arduino-uno';
}

/** Read and validate a .vlx file. Throws an Error with a readable message. */
export async function readVlxFile(file: File): Promise<VlxWithUstaad> {
  if (file.size > MAX_VLX_BYTES) throw new VlxParseError(ustaadI18n.t('projects.fileTooLarge'));
  return (await parseVlxFile(file)) as VlxWithUstaad;
}

/** Name for an imported project: the name stored in the file, else the file name without extension. */
export function importedName(vlx: VlxWithUstaad, fileName: string): string {
  const fromFile = fileName.replace(/\.[^.]+$/, '').trim();
  const n = typeof vlx.name === 'string' ? vlx.name.trim() : '';
  return n || fromFile || ustaadI18n.t('projects.defaultName');
}

export async function importProjectFile(file: File): Promise<ProjectDoc> {
  const vlx = await readVlxFile(file);
  const payload = vlxToPayload(vlx);
  const thumb = buildThumbnail(payload);
  return projectsStore.create({
    name: importedName(vlx, file.name),
    board: boardOfPayload(payload),
    payload,
    ...(thumb ? { thumbnail: thumb } : {}),
  });
}

export function exportProject(project: ProjectDoc): string {
  if (isUnopenedTemplate(project.payload)) throw new Error(ustaadI18n.t('projects.openBeforeExport'));
  const name = vlxFileName(project.name);
  const ok = downloadTextFile(name, serializeVlx(payloadToVlx(project.payload, project.name)));
  if (!ok) throw new Error(ustaadI18n.t('projects.downloadBlocked'));
  return name;
}

let registered = false;
/** Registers Export and Import on the My Projects page. Safe to call more than once. */
export function registerProjectFileActions(): void {
  if (registered) return;
  registered = true;
  registerProjectAction('export', (p) => {
    exportProject(p);
  });
  registerProjectImporter({
    accept: '.vlx,application/json',
    importFile: async (f) => {
      await importProjectFile(f);
    },
  });
}
