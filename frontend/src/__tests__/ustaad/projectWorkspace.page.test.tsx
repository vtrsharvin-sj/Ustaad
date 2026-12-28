// @vitest-environment jsdom
// Task 15.3: the open personal project (load, autosave, rename, recovery) and its separation from topics.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { RecoveryBanner } from '../../ustaad/components/Workspace/RecoveryBanner';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { getLesson } from '../../ustaad/lessons';
import { AUTOSAVE_DELAY_MS } from '../../ustaad/services/autosave';
import {
  createProjectWorkspace,
  payloadToSnapshot,
  type ProjectWorkspaceDeps,
} from '../../ustaad/services/projectWorkspace';
import { localRecovery, recoveryOffer, recoveryKey, type RecoveryEntry } from '../../ustaad/services/recovery';
import { saveStatus } from '../../ustaad/services/saveStatus';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import type { ProjectDoc } from '../../ustaad/services/storage/types';
import { loadLessonIntoWorkspace } from '../../ustaad/services/lessonLauncher';
import { createTopicWorkspace, realTopicDeps } from '../../ustaad/services/topicWorkspace';
import { applyWorkspace, captureWorkspace, type WorkspaceSnapshot } from '../../ustaad/services/workspaceSnapshot';
import { useProjectStore } from '../../store/useProjectStore';
import { clearWorkspaceForStarter } from '../../components/editor/NewProjectDialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const snap = (code: string): WorkspaceSnapshot => ({
  files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: code }] },
  activeGroupId: 'group-arduino-uno',
  components: [{ id: 'led1' }],
  wires: [{ id: 'w1' }],
  boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 0, y: 0 }],
  activeBoardId: 'arduino-uno',
});
const project = (over: Partial<ProjectDoc> = {}): ProjectDoc => ({
  id: 'p1', name: 'Robot', board: 'arduino-uno', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  payload: { ...snap('// saved') }, ...over,
});
const codeOf = (s: WorkspaceSnapshot) => s.files['group-arduino-uno'][0].content;

function setup() {
  const repos = createMemoryRepos();
  let current = snap('// saved');
  let nowMs = 5_000_000;
  const timers = new Map<number, { at: number; fn: () => void }>();
  let nextTimer = 1;
  const applied: WorkspaceSnapshot[] = [];
  const opened: string[] = [];
  const deps: ProjectWorkspaceDeps = {
    getRepo: async () => repos.projects,
    capture: () => structuredClone(current),
    apply: (s) => {
      applied.push(structuredClone(s));
      current = structuredClone(s);
    },
    now: () => new Date(nowMs).toISOString(),
    nowMs: () => nowMs,
    setTimer: (fn, ms) => {
      const id = nextTimer++;
      timers.set(id, { at: nowMs + ms, fn });
      return id;
    },
    clearTimer: (h) => void timers.delete(h as number),
    recovery: localRecovery,
    durable: () => true,
    onOpened: (id) => void opened.push(id),
  };
  const advance = async (ms: number) => {
    nowMs += ms;
    for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
      if (t.at <= nowMs) {
        timers.delete(id);
        t.fn();
      }
    }
    await new Promise((r) => setTimeout(r, 0));
  };
  return {
    repos, deps, applied, opened, advance,
    svc: createProjectWorkspace(deps),
    edit: (code: string) => {
      current = snap(code);
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  saveStatus.reset();
  recoveryOffer.set(null);
});

describe('project workspace: open', () => {
  it('reports a missing project and applies nothing', async () => {
    const s = setup();
    expect(await s.svc.open('nope')).toBe('missing');
    expect(s.applied).toHaveLength(0);
    expect(s.svc.getState().status).toBe('missing');
  });

  it('puts the saved project on the canvas and remembers it as the last project', async () => {
    const s = setup();
    await s.repos.projects.put(project({ payload: { ...snap('// my robot') } }));
    expect(await s.svc.open('p1')).toBe('ready');
    expect(codeOf(s.applied[0])).toBe('// my robot');
    expect(s.svc.getState()).toMatchObject({ status: 'ready', id: 'p1', name: 'Robot' });
    expect(s.opened).toEqual(['p1']);
    expect(saveStatus.get()).toBe('saved');
  });

  it('opens a payload without boards as a blank Arduino Uno', () => {
    const blank = payloadToSnapshot({});
    expect(blank.boards).toHaveLength(1);
    expect((blank.boards[0] as { boardKind: string }).boardKind).toBe('arduino-uno');
    expect(Object.keys(blank.files)).toEqual(['group-arduino-uno']);
  });
});

describe('project workspace: autosave', () => {
  it('ignores the loader settling, then saves edits after the debounce and updates updatedAt', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    await s.svc.open('p1');
    s.svc.markDirty(); // loader settling
    expect(s.svc.hasPending()).toBe(false);
    await s.advance(700);
    s.edit('// typed');
    s.svc.markDirty();
    expect(saveStatus.get()).toBe('saving');
    await s.advance(AUTOSAVE_DELAY_MS + 1);
    const doc = (await s.repos.projects.get('p1'))!;
    expect(codeOf(doc.payload as unknown as WorkspaceSnapshot)).toBe('// typed');
    expect(doc.updatedAt).not.toBe('2026-01-01T00:00:00.000Z');
    expect(doc.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(typeof doc.savedRev).toBe('number');
    expect(saveStatus.get()).toBe('saved');
  });

  it('rename is saved with the project and validated', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    await s.svc.open('p1');
    expect(s.svc.rename('   ')).toBe('empty');
    expect(s.svc.rename('x'.repeat(61))).toBe('tooLong');
    expect(s.svc.rename('  Line follower  ')).toBeNull();
    expect(s.svc.getState().name).toBe('Line follower');
    await s.advance(AUTOSAVE_DELAY_MS + 1);
    expect((await s.repos.projects.get('p1'))!.name).toBe('Line follower');
  });

  it('keeps the work and shows an error when the disk is full, then saves once space is back', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    await s.svc.open('p1');
    await s.advance(700);
    const realPut = s.repos.projects.put;
    s.repos.projects.put = async () => {
      throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    };
    s.edit('// big change');
    s.svc.markDirty();
    await s.advance(AUTOSAVE_DELAY_MS + 1);
    expect(saveStatus.get()).toBe('error');
    expect(s.svc.hasPending()).toBe(true);
    expect(codeOf((await s.repos.projects.get('p1'))!.payload as unknown as WorkspaceSnapshot)).toBe('// saved');
    s.repos.projects.put = realPut;
    await s.svc.flush();
    expect(codeOf((await s.repos.projects.get('p1'))!.payload as unknown as WorkspaceSnapshot)).toBe('// big change');
    expect(saveStatus.get()).toBe('saved');
  });

  it('never touches topic workspaces or other projects', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    await s.repos.projects.put(project({ id: 'p2', name: 'Other' }));
    await s.repos.lessonWorkspaces.put({
      lessonId: 'l4', contentVersion: 1, step: 0, files: {}, components: [], wires: [], boards: [], savedAt: 'x',
    });
    const topicBefore = JSON.stringify(await s.repos.lessonWorkspaces.get('l4'));
    const otherBefore = JSON.stringify(await s.repos.projects.get('p2'));
    await s.svc.open('p1');
    await s.advance(700);
    s.edit('// work');
    s.svc.markDirty();
    await s.svc.flush();
    await s.svc.close();
    expect(JSON.stringify(await s.repos.lessonWorkspaces.get('l4'))).toBe(topicBefore);
    expect(JSON.stringify(await s.repos.projects.get('p2'))).toBe(otherBefore);
  });

  it('close saves pending work under the project that was open', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    await s.repos.projects.put(project({ id: 'p2', name: 'Second' }));
    await s.svc.open('p1');
    await s.advance(700);
    s.edit('// leaving p1');
    s.svc.markDirty();
    await s.svc.open('p2');
    expect(codeOf((await s.repos.projects.get('p1'))!.payload as unknown as WorkspaceSnapshot)).toBe('// leaving p1');
    expect(codeOf((await s.repos.projects.get('p2'))!.payload as unknown as WorkspaceSnapshot)).toBe('// saved');
  });
});

describe('crash recovery', () => {
  const entry = (code: string, id = 'p1'): RecoveryEntry => ({
    v: 1, kind: 'project', id, rev: Date.now() + 1, at: '2026-02-02T10:00:00.000Z', snapshot: snap(code),
  });

  it('offers unsaved changes that differ from the saved project, without applying them', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    localRecovery.write(entry('// unsaved typing'));
    await s.svc.open('p1');
    const offer = recoveryOffer.get();
    expect(offer).toMatchObject({ kind: 'project', id: 'p1', at: '2026-02-02T10:00:00.000Z' });
    expect(codeOf(s.applied[s.applied.length - 1])).toBe('// saved');
    expect(localStorage.getItem(recoveryKey('project', 'p1'))).not.toBeNull();
  });

  it('Restore puts the copy on the canvas, saves it and removes the copy', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    localRecovery.write(entry('// unsaved typing'));
    await s.svc.open('p1');
    recoveryOffer.get()!.restore();
    await s.advance(0);
    expect(codeOf(s.applied[s.applied.length - 1])).toBe('// unsaved typing');
    expect(recoveryOffer.get()).toBeNull();
    await s.advance(AUTOSAVE_DELAY_MS + 1);
    expect(codeOf((await s.repos.projects.get('p1'))!.payload as unknown as WorkspaceSnapshot)).toBe('// unsaved typing');
    expect(localStorage.getItem(recoveryKey('project', 'p1'))).toBeNull();
  });

  it('Discard removes the copy and keeps the saved project', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    localRecovery.write(entry('// unsaved typing'));
    await s.svc.open('p1');
    recoveryOffer.get()!.discard();
    expect(recoveryOffer.get()).toBeNull();
    expect(localStorage.getItem(recoveryKey('project', 'p1'))).toBeNull();
    expect(codeOf((await s.repos.projects.get('p1'))!.payload as unknown as WorkspaceSnapshot)).toBe('// saved');
  });

  it('drops a copy that is identical to the saved project (nothing is lost)', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    localRecovery.write(entry('// saved'));
    await s.svc.open('p1');
    expect(recoveryOffer.get()).toBeNull();
    expect(localStorage.getItem(recoveryKey('project', 'p1'))).toBeNull();
  });

  it('does not overwrite or delete the offered copy while the learner keeps editing', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    localRecovery.write(entry('// unsaved typing'));
    await s.svc.open('p1');
    await s.advance(700);
    s.edit('// new work');
    s.svc.markDirty();
    await s.advance(AUTOSAVE_DELAY_MS + 1); // journal and save both run
    expect(codeOf(localRecovery.read('project', 'p1')!.snapshot)).toBe('// unsaved typing');
    expect(recoveryOffer.get()).not.toBeNull();
  });

  it('keeps a synchronous copy while there are unsaved changes and removes it after the save', async () => {
    const s = setup();
    await s.repos.projects.put(project());
    await s.svc.open('p1');
    await s.advance(700);
    s.edit('// typing');
    s.svc.markDirty();
    s.svc.journalNow(); // what pagehide does
    expect(codeOf(localRecovery.read('project', 'p1')!.snapshot)).toBe('// typing');
    await s.advance(AUTOSAVE_DELAY_MS + 1);
    expect(localRecovery.read('project', 'p1')).toBeNull();
  });

  it('ignores a damaged copy', () => {
    localStorage.setItem(recoveryKey('project', 'p1'), '{"v":1,"kind":"project","id":"p1"');
    expect(localRecovery.read('project', 'p1')).toBeNull();
    localStorage.setItem(recoveryKey('project', 'p1'), JSON.stringify({ v: 1, kind: 'project', id: 'p1', rev: 1, at: 'x', snapshot: { files: 3 } }));
    expect(localRecovery.read('project', 'p1')).toBeNull();
  });
});

describe('RecoveryBanner', () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await setUstaadLanguage('en-IN');
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });
  const show = () =>
    act(() => root.render(createElement(UstaadI18nProvider, null, createElement(RecoveryBanner, { kind: 'project', id: 'p1' }))));

  it('renders nothing without an offer', () => {
    show();
    expect(host.querySelector('[data-testid="recovery-banner"]')).toBeNull();
  });

  it('shows Restore and Discard for its own workspace only, and they call the offer', () => {
    const calls: string[] = [];
    show();
    act(() => recoveryOffer.set({ kind: 'topic', id: 'p1', at: '2026-02-02T10:00:00.000Z', restore: () => {}, discard: () => {} }));
    expect(host.querySelector('[data-testid="recovery-banner"]')).toBeNull();
    act(() =>
      recoveryOffer.set({
        kind: 'project', id: 'p1', at: '2026-02-02T10:00:00.000Z',
        restore: () => void calls.push('restore'), discard: () => void calls.push('discard'),
      }),
    );
    const banner = host.querySelector('[data-testid="recovery-banner"]')!;
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain('Restore unsaved changes');
    act(() => (host.querySelector('[data-testid="recovery-restore"]') as HTMLButtonElement).click());
    act(() => (host.querySelector('[data-testid="recovery-discard"]') as HTMLButtonElement).click());
    expect(calls).toEqual(['restore', 'discard']);
  });
});

describe('topics and projects stay separate (real Velxio stores)', () => {
  const attach = () =>
    useProjectStore.setState({ currentProject: { id: 'velxio-proj', slug: 'mine', name: 'Mine' } as never });

  beforeEach(() => clearWorkspaceForStarter());

  it('starting a topic detaches any open Velxio project, so it cannot be overwritten', async () => {
    const repos = createMemoryRepos();
    const topic = createTopicWorkspace({ ...realTopicDeps, getRepo: async () => repos.lessonWorkspaces, recovery: undefined });
    attach();
    expect(await topic.load(getLesson('l2')!)).toBe(true);
    expect(useProjectStore.getState().currentProject).toBeNull();
  });

  it('restoring a saved topic workspace also detaches it', async () => {
    const repos = createMemoryRepos();
    const lesson = getLesson('l2')!;
    const topic = createTopicWorkspace({ ...realTopicDeps, getRepo: async () => repos.lessonWorkspaces, recovery: undefined });
    await topic.load(lesson);
    const saved = captureWorkspace();
    await repos.lessonWorkspaces.put({
      lessonId: lesson.id, contentVersion: lesson.contentVersion, step: 0, ...saved, savedAt: 'x',
    });
    attach();
    await topic.load(lesson);
    expect(useProjectStore.getState().currentProject).toBeNull();
  });

  it('opening a personal project detaches any Velxio project and puts the project on the canvas', async () => {
    const repos = createMemoryRepos();
    await loadLessonIntoWorkspace(getLesson('l2')!);
    const real = captureWorkspace();
    const gid = real.activeGroupId;
    real.files[gid] = [{ name: 'sketch.ino', content: '// from my project' }];
    await repos.projects.put(project({ payload: { ...real } }));
    clearWorkspaceForStarter();
    const svc = createProjectWorkspace({
      getRepo: async () => repos.projects,
      capture: captureWorkspace,
      apply: applyWorkspace,
      now: () => new Date().toISOString(),
      nowMs: () => Date.now(),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    });
    attach();
    expect(await svc.open('p1')).toBe('ready');
    expect(useProjectStore.getState().currentProject).toBeNull();
    expect(captureWorkspace().files[gid][0].content).toBe('// from my project');
    await svc.close();
  });
});
