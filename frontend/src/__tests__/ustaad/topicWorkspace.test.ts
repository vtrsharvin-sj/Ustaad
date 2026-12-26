// @vitest-environment jsdom
// Task 7.7: per-topic workspaces. Restore-vs-starter, debounced autosave, reset, and project separation.
import { describe, it, expect, beforeEach } from 'vitest';
import {
  AUTOSAVE_DELAY_MS,
  QUIET_AFTER_LOAD_MS,
  createTopicWorkspace,
  toSnapshot,
  type TopicWorkspaceDeps,
} from '../../ustaad/services/topicWorkspace';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import type { ProjectDoc } from '../../ustaad/services/storage/types';
import { saveStatus } from '../../ustaad/services/saveStatus';
import { getLesson } from '../../ustaad/lessons';
import type { WorkspaceSnapshot } from '../../ustaad/services/workspaceSnapshot';

const lesson = getLesson('l4')!;

const snapshot = (code: string): WorkspaceSnapshot => ({
  files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: code }] },
  activeGroupId: 'group-arduino-uno',
  components: [{ id: 'led1' }],
  wires: [{ id: 'w1' }],
  boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 0, y: 0 }],
  activeBoardId: 'arduino-uno',
});

/** Fake clock and timers so the debounce is tested without waiting. */
function setup() {
  const repos = createMemoryRepos();
  let current = snapshot('// starter');
  let nowMs = 1_000_000;
  const timers = new Map<number, { at: number; fn: () => void }>();
  let nextTimer = 1;
  const applied: WorkspaceSnapshot[] = [];
  const starters: string[] = [];
  const deps: TopicWorkspaceDeps = {
    getRepo: async () => repos.lessonWorkspaces,
    capture: () => structuredClone(current),
    apply: (s) => {
      applied.push(s);
      current = structuredClone(s);
    },
    loadStarter: async (l) => {
      starters.push(l.id);
      current = snapshot('// starter');
      return true;
    },
    now: () => new Date(nowMs).toISOString(),
    nowMs: () => nowMs,
    setTimer: (fn, ms) => {
      const id = nextTimer++;
      timers.set(id, { at: nowMs + ms, fn });
      return id;
    },
    clearTimer: (h) => void timers.delete(h as number),
  };
  const advance = async (ms: number) => {
    nowMs += ms;
    for (const [id, t] of [...timers]) {
      if (t.at <= nowMs) {
        timers.delete(id);
        t.fn();
      }
    }
    await new Promise((r) => setTimeout(r, 0));
  };
  return {
    repos,
    deps,
    svc: createTopicWorkspace(deps),
    applied,
    starters,
    advance,
    edit: (code: string) => {
      current = snapshot(code);
    },
    current: () => current,
    pendingTimers: () => timers.size,
  };
}

beforeEach(() => saveStatus.reset());

describe('topic workspace: restore or starter', () => {
  it('loads the starter when nothing is saved', async () => {
    const s = setup();
    expect(await s.svc.load(lesson)).toBe(true);
    expect(s.starters).toEqual(['l4']);
    expect(s.applied).toHaveLength(0);
  });

  it('restores the saved workspace instead of the starter', async () => {
    const s = setup();
    await s.repos.lessonWorkspaces.put({
      lessonId: 'l4', contentVersion: lesson.contentVersion, step: 2, ...snapshot('// my edit'), savedAt: 'x',
    });
    expect(await s.svc.load(lesson)).toBe(true);
    expect(s.starters).toHaveLength(0);
    expect(s.applied).toHaveLength(1);
    expect(s.applied[0].files['group-arduino-uno'][0].content).toBe('// my edit');
    expect(saveStatus.get()).toBe('saved');
  });

  it('ignores a saved workspace written for another content version', async () => {
    const s = setup();
    await s.repos.lessonWorkspaces.put({
      lessonId: 'l4', contentVersion: lesson.contentVersion + 1, step: 0, ...snapshot('// old'), savedAt: 'x',
    });
    await s.svc.load(lesson);
    expect(s.starters).toEqual(['l4']);
    expect(s.applied).toHaveLength(0);
  });

  it('does not apply anything when a newer start has taken over', async () => {
    const s = setup();
    await s.repos.lessonWorkspaces.put({
      lessonId: 'l4', contentVersion: lesson.contentVersion, step: 0, ...snapshot('// mine'), savedAt: 'x',
    });
    expect(await s.svc.load(lesson, () => true)).toBe(false);
    expect(s.applied).toHaveLength(0);
    expect(s.starters).toHaveLength(0);
  });

  it('rejects malformed saved documents', () => {
    expect(toSnapshot({ lessonId: 'l4', contentVersion: 1, step: 0, files: null, components: [], wires: [], boards: [], savedAt: '' })).toBeNull();
  });
});

describe('topic workspace: autosave', () => {
  it('writes once, after the debounce, and reports saving then saved', async () => {
    const s = setup();
    await s.svc.load(lesson);
    await s.advance(QUIET_AFTER_LOAD_MS + 1);
    s.edit('// typed');
    s.svc.markDirty(lesson, 1);
    expect(saveStatus.get()).toBe('saving');
    await s.advance(AUTOSAVE_DELAY_MS - 1);
    expect(await s.repos.lessonWorkspaces.get('l4')).toBeUndefined();
    await s.advance(2);
    const doc = await s.repos.lessonWorkspaces.get('l4');
    expect((doc!.files as WorkspaceSnapshot['files'])['group-arduino-uno'][0].content).toBe('// typed');
    expect(doc!.step).toBe(1);
    expect(saveStatus.get()).toBe('saved');
  });

  it('saves within 2 seconds of the last change', () => {
    expect(AUTOSAVE_DELAY_MS).toBeLessThanOrEqual(2000);
  });

  it('flush writes pending changes now', async () => {
    const s = setup();
    await s.svc.load(lesson);
    await s.advance(QUIET_AFTER_LOAD_MS + 1);
    s.edit('// before leaving');
    s.svc.markDirty(lesson, 0);
    await s.svc.flush();
    expect(s.svc.hasPending()).toBe(false);
    expect(s.pendingTimers()).toBe(0);
    expect(await s.repos.lessonWorkspaces.get('l4')).toBeDefined();
  });

  it('ignores changes made while a topic loads and just after', async () => {
    const s = setup();
    const load = s.svc.load(lesson);
    s.svc.markDirty(lesson, 0); // loader writing to the stores
    await load;
    s.svc.markDirty(lesson, 0); // loader settling
    expect(s.svc.hasPending()).toBe(false);
    await s.advance(QUIET_AFTER_LOAD_MS + 1);
    s.svc.markDirty(lesson, 0);
    expect(s.svc.hasPending()).toBe(true);
  });

  it('a save for one topic is written under that topic when another starts', async () => {
    const s = setup();
    await s.svc.load(lesson);
    await s.advance(QUIET_AFTER_LOAD_MS + 1);
    s.edit('// l4 work');
    s.svc.markDirty(lesson, 0);
    await s.svc.flush(); // what the session does before loading the next topic
    await s.svc.load(getLesson('l5')!);
    expect(await s.repos.lessonWorkspaces.get('l4')).toBeDefined();
    expect(await s.repos.lessonWorkspaces.get('l5')).toBeUndefined();
  });

  it('shows an error when the repository fails', async () => {
    const s = setup();
    s.deps.getRepo = async () => {
      throw new Error('disk full');
    };
    await s.svc.load(lesson);
    await s.advance(QUIET_AFTER_LOAD_MS + 1);
    s.svc.markDirty(lesson, 0);
    await s.svc.flush();
    expect(saveStatus.get()).toBe('error');
  });
});

describe('topic workspace: reset', () => {
  it('forgets the saved workspace and loads the starter again', async () => {
    const s = setup();
    await s.repos.lessonWorkspaces.put({
      lessonId: 'l4', contentVersion: lesson.contentVersion, step: 0, ...snapshot('// mine'), savedAt: 'x',
    });
    s.svc.markDirty(lesson, 0);
    expect(await s.svc.reset(lesson)).toBe(true);
    expect(await s.repos.lessonWorkspaces.get('l4')).toBeUndefined();
    expect(s.starters).toEqual(['l4']);
    expect(s.svc.hasPending()).toBe(false);
    // the next visit gets the starter, not the old edit
    await s.svc.load(lesson);
    expect(s.applied).toHaveLength(0);
  });
});

describe('topic workspace never touches personal projects', () => {
  it('leaves ProjectRepo records unchanged across load, autosave and reset', async () => {
    const s = setup();
    const project: ProjectDoc = {
      id: 'p1', name: 'My robot', board: 'arduino-uno', createdAt: 'a', updatedAt: 'b', payload: { files: { a: 1 } },
    };
    await s.repos.projects.put(project);
    const before = JSON.stringify(await s.repos.projects.list());
    await s.svc.load(lesson);
    await s.advance(QUIET_AFTER_LOAD_MS + 1);
    s.edit('// topic work');
    s.svc.markDirty(lesson, 0);
    await s.svc.flush();
    await s.svc.reset(lesson);
    expect(JSON.stringify(await s.repos.projects.list())).toBe(before);
  });
});
