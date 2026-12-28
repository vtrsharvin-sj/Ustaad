// @vitest-environment jsdom
// Tasks 15.3, 15.4 and 15.7 at service level: templates are built on first open and saved as the project's
// own circuit, damaged payloads are refused, thumbnails are stored, and runtime board state is never saved.
// (Load, autosave, rename and recovery are covered in projectWorkspace.page.test.tsx.)
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createProjectWorkspace,
  isMalformedPayload,
  payloadToSnapshot,
  snapshotToPayload,
  type ProjectWorkspaceDeps,
} from '../../ustaad/services/projectWorkspace';
import { recoveryOffer } from '../../ustaad/services/recovery';
import { saveStatus } from '../../ustaad/services/saveStatus';
import { createMemoryProjectRepo } from '../../ustaad/services/storage/memoryRepo';
import type { ProjectDoc, ProjectRepo } from '../../ustaad/services/storage/types';
import type { WorkspaceSnapshot } from '../../ustaad/services/workspaceSnapshot';

const snap = (code: string): WorkspaceSnapshot => ({
  files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: code }] },
  activeGroupId: 'group-arduino-uno',
  components: [{ id: 'led1', metadataId: 'led', x: 10, y: 20, properties: {} }],
  wires: [],
  boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 0, y: 0, activeFileGroupId: 'group-arduino-uno' }],
  activeBoardId: 'arduino-uno',
});
const doc = (id: string, payload: ProjectDoc['payload']): ProjectDoc => ({
  id,
  name: `Project ${id}`,
  board: 'arduino-uno',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  payload,
});
const codeOf = (p: ProjectDoc['payload']) => (p.files as WorkspaceSnapshot['files'])['group-arduino-uno'][0].content;

function harness(repo: ProjectRepo = createMemoryProjectRepo(), opts: { templateOk?: boolean } = {}) {
  let canvas: WorkspaceSnapshot = snap('// empty');
  let now = 1_000_000;
  const timers: { fn: () => void; at: number }[] = [];
  const templates: string[] = [];
  const applied: WorkspaceSnapshot[] = [];
  const deps: ProjectWorkspaceDeps = {
    getRepo: async () => repo,
    capture: () => structuredClone(canvas),
    apply: (s) => {
      applied.push(structuredClone(s));
      canvas = structuredClone(s);
    },
    loadTemplate: async (lessonId) => {
      templates.push(lessonId);
      if (opts.templateOk === false) return false;
      canvas = snap(`// template ${lessonId}`);
      return true;
    },
    thumbnail: () => 'data:image/svg+xml,thumb',
    now: () => new Date(now).toISOString(),
    nowMs: () => now,
    setTimer: (fn, ms) => {
      const t = { fn, at: now + ms };
      timers.push(t);
      return t;
    },
    clearTimer: (h) => {
      const i = timers.indexOf(h as (typeof timers)[number]);
      if (i >= 0) timers.splice(i, 1);
    },
    durable: () => true,
  };
  return {
    svc: createProjectWorkspace(deps),
    repo,
    templates,
    applied,
    canvas: () => canvas,
    setCanvas: (s: WorkspaceSnapshot) => {
      canvas = s;
    },
    async tick(ms: number) {
      now += ms;
      for (const t of [...timers].sort((a, b) => a.at - b.at)) {
        if (t.at <= now && timers.includes(t)) {
          timers.splice(timers.indexOf(t), 1);
          t.fn();
        }
      }
      for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
    },
  };
}

const TEMPLATE = { templateLessonId: 'l4', files: {}, components: [], wires: [], boards: [], activeBoardId: null };

beforeEach(() => {
  recoveryOffer.set(null);
  saveStatus.reset();
});

describe('project templates (task 15.7)', () => {
  it('builds the topic circuit on first open and saves it as the project circuit', async () => {
    const h = harness();
    await h.repo.put(doc('t1', TEMPLATE));
    expect(await h.svc.open('t1')).toBe('ready');
    expect(h.templates).toEqual(['l4']);
    expect(h.applied).toHaveLength(0);
    await h.tick(1600);
    const saved = (await h.repo.get('t1'))!;
    expect(saved.payload.templateLessonId).toBeUndefined();
    expect(codeOf(saved.payload)).toBe('// template l4');
    expect((saved.payload.boards as unknown[]).length).toBe(1);
    expect(saved.name).toBe('Project t1');

    // The next open uses the saved circuit, not the template.
    const h2 = harness(h.repo);
    await h2.svc.open('t1');
    expect(h2.templates).toEqual([]);
    expect(codeOf(snapshotToPayload(h2.canvas()))).toBe('// template l4');
  });

  it('reports an error when the template cannot be built, and saves nothing', async () => {
    const h = harness(undefined, { templateOk: false });
    await h.repo.put(doc('t1', TEMPLATE));
    expect(await h.svc.open('t1')).toBe('error');
    await h.tick(2000);
    expect((await h.repo.get('t1'))!.payload).toEqual(TEMPLATE);
  });
});

describe('damaged data', () => {
  it('refuses a malformed payload without touching the canvas or the record', async () => {
    const h = harness();
    const bad = { ...doc('bad', snap('x').files as never), payload: { files: 'oops', boards: {} } as never };
    await h.repo.put(bad);
    expect(await h.svc.open('bad')).toBe('corrupt');
    expect(h.svc.getState()).toMatchObject({ status: 'corrupt', id: 'bad' });
    expect(h.applied).toHaveLength(0);
    expect((await h.repo.get('bad'))!.payload).toEqual(bad.payload);
  });

  it('tells damage from missing fields', () => {
    expect(isMalformedPayload({})).toBe(false);
    expect(isMalformedPayload({ files: {}, boards: [] })).toBe(false);
    expect(isMalformedPayload(null)).toBe(true);
    expect(isMalformedPayload({ files: [] })).toBe(true);
    expect(isMalformedPayload({ wires: 'x' })).toBe(true);
  });
});

describe('opening is not editing', () => {
  it('a change that leaves the canvas as stored (defaults filled in by the loader) is not written', async () => {
    const h = harness();
    const stored = doc('p1', snapshotToPayload(snap('a')));
    await h.repo.put(stored);
    await h.svc.open('p1');
    await h.tick(700);
    // The editor mounts and touches the stores without changing the content.
    h.setCanvas(structuredClone(h.canvas()));
    h.svc.markDirty();
    expect(saveStatus.get()).toBe('saving');
    await h.tick(1600);
    expect(saveStatus.get()).toBe('saved');
    const after = (await h.repo.get('p1'))!;
    expect(after.updatedAt).toBe(stored.updatedAt);
    expect(after.savedRev).toBeUndefined();
    // A real edit, and then a rename, are still saved.
    h.setCanvas(snap('b'));
    h.svc.markDirty();
    await h.tick(1600);
    expect(codeOf((await h.repo.get('p1'))!.payload)).toBe('b');
    expect(h.svc.rename('New name')).toBeNull();
    await h.tick(1600);
    expect((await h.repo.get('p1'))!.name).toBe('New name');
  });
});

describe('what is stored', () => {
  it('saves a thumbnail and the active board kind, and drops runtime board state', async () => {
    const h = harness();
    await h.repo.put(doc('p1', snapshotToPayload(snap('a'))));
    await h.svc.open('p1');
    await h.tick(700);
    const s = snap('void setup(){}');
    s.boards = [{ id: 'esp32', boardKind: 'esp32', x: 0, y: 0, activeFileGroupId: 'group-esp32', compiledProgram: 'BIG', serialOutput: 'hi', running: true }];
    s.activeBoardId = 'esp32';
    h.setCanvas(s);
    h.svc.markDirty();
    await h.tick(1600);
    const saved = (await h.repo.get('p1'))!;
    expect(saved.thumbnail).toBe('data:image/svg+xml,thumb');
    expect(saved.board).toBe('esp32');
    expect((saved.payload.boards as Record<string, unknown>[])[0]).toEqual({ id: 'esp32', boardKind: 'esp32', x: 0, y: 0, activeFileGroupId: 'group-esp32' });
  });

  it('round-trips snapshots and opens a board-less payload as a blank Uno', () => {
    const s = snap('x');
    expect(payloadToSnapshot(snapshotToPayload(s))).toEqual(s);
    expect((payloadToSnapshot({}).boards[0] as { boardKind: string }).boardKind).toBe('arduino-uno');
  });
});
