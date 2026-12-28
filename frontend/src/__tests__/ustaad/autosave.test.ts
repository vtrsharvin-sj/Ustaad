// @vitest-environment jsdom
// Task 15.3: the generic autosave engine and the hook that feeds it from the page lifecycle.
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import {
  AUTOSAVE_DELAY_MS,
  JOURNAL_THROTTLE_MS,
  RETRY_MAX_MS,
  createAutosave,
  isQuotaError,
  retryDelay,
  type AutosaveFailure,
} from '../../ustaad/services/autosave';
import type { SaveState } from '../../ustaad/services/saveStatus';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { useAutosave } from '../../ustaad/hooks/useAutosave';

function clock() {
  let now = 1_000_000;
  const timers = new Map<number, { at: number; fn: () => void }>();
  let next = 1;
  return {
    nowMs: () => now,
    setTimer: (fn: () => void, ms: number) => {
      const id = next++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimer: (h: unknown) => void timers.delete(h as number),
    pending: () => timers.size,
    async advance(ms: number) {
      now += ms;
      for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
        if (t.at <= now) {
          timers.delete(id);
          t.fn();
        }
      }
      await new Promise((r) => setTimeout(r, 0));
    },
  };
}

/** A repository whose writes can be delayed or made to fail. */
function fakeStore() {
  const store = { rev: undefined as number | undefined, value: '' };
  const writes: { value: string; rev: number }[] = [];
  const ctl = {
    fail: null as unknown,
    /** Resolve writes only when released. */
    gate: null as null | Promise<void>,
    /** Pretend the read-back finds an older revision. */
    staleReadBack: false,
  };
  return {
    store,
    writes,
    ctl,
    async write(value: string, rev: number) {
      if (ctl.gate) await ctl.gate;
      if (ctl.fail) throw ctl.fail;
      writes.push({ value, rev });
      store.rev = rev;
      store.value = value;
    },
    async readRevision() {
      return ctl.staleReadBack ? 1 : store.rev;
    },
  };
}

function setup(opts: { journal?: boolean; durable?: () => boolean } = {}) {
  const c = clock();
  const repo = fakeStore();
  let current = 'v0';
  const states: SaveState[] = [];
  const failures: AutosaveFailure[] = [];
  const journal: { value: string; rev: number }[] = [];
  let journalCleared = 0;
  const engine = createAutosave<string>({
    capture: () => current,
    write: (v, rev) => repo.write(v, rev),
    readRevision: () => repo.readRevision(),
    journal: opts.journal ? (v, rev) => void journal.push({ value: v, rev }) : undefined,
    clearJournal: opts.journal ? () => void journalCleared++ : undefined,
    durable: opts.durable,
    onStatus: (s) => void states.push(s),
    onFailure: (f) => void failures.push(f),
    ...c,
  });
  return {
    c, repo, engine, states, failures, journal,
    journalCleared: () => journalCleared,
    edit(v: string) {
      current = v;
      engine.markDirty();
    },
    last: () => states[states.length - 1],
  };
}

describe('autosave engine: debounce and status', () => {
  it('saves once, after the debounce, and shows Saved only after the write', async () => {
    const s = setup();
    s.edit('a');
    expect(s.last()).toBe('saving');
    await s.c.advance(AUTOSAVE_DELAY_MS - 1);
    expect(s.repo.writes).toHaveLength(0);
    expect(s.last()).toBe('saving');
    await s.c.advance(2);
    expect(s.repo.writes).toEqual([expect.objectContaining({ value: 'a' })]);
    expect(s.last()).toBe('saved');
    expect(s.engine.hasPending()).toBe(false);
  });

  it('restarts the debounce on every change and writes the latest value', async () => {
    const s = setup();
    s.edit('a');
    await s.c.advance(1000);
    s.edit('b');
    await s.c.advance(1000);
    expect(s.repo.writes).toHaveLength(0);
    await s.c.advance(600);
    expect(s.repo.writes.map((w) => w.value)).toEqual(['b']);
  });

  it('never reports Saved while a newer change is waiting', async () => {
    const s = setup();
    let release!: () => void;
    s.repo.ctl.gate = new Promise<void>((r) => (release = r));
    s.edit('a');
    await s.c.advance(AUTOSAVE_DELAY_MS + 1); // write of "a" starts and waits on the gate
    s.edit('b'); // changed during the write
    s.repo.ctl.gate = null;
    release();
    await s.c.advance(0);
    expect(s.states).not.toContain('saved');
    expect(s.last()).toBe('saving');
    expect(s.engine.hasPending()).toBe(true);
    await s.c.advance(AUTOSAVE_DELAY_MS + 1);
    expect(s.repo.writes.map((w) => w.value)).toEqual(['a', 'b']);
    expect(s.last()).toBe('saved');
  });

  it('does not report Saved when the read-back finds an older revision', async () => {
    const s = setup();
    s.repo.ctl.staleReadBack = true;
    s.edit('a');
    await s.c.advance(AUTOSAVE_DELAY_MS + 1);
    expect(s.last()).toBe('error');
    expect(s.states).not.toContain('saved');
    expect(s.engine.hasPending()).toBe(true);
  });

  it('shows "memory" instead of Saved when storage is not durable', async () => {
    const s = setup({ durable: () => false });
    s.edit('a');
    await s.c.advance(AUTOSAVE_DELAY_MS + 1);
    expect(s.last()).toBe('memory');
    expect(s.states).not.toContain('saved');
  });
});

describe('autosave engine: ordering and revisions', () => {
  it('serialises writes: a slow first save finishes before the second starts', async () => {
    const s = setup();
    let release!: () => void;
    s.repo.ctl.gate = new Promise<void>((r) => (release = r));
    s.edit('a');
    const first = s.engine.flush();
    await s.c.advance(0); // the write of "a" has started and waits on the gate
    s.edit('b');
    const second = s.engine.flush();
    await s.c.advance(0);
    expect(s.repo.writes).toHaveLength(0); // "a" is still waiting; "b" has not started
    s.repo.ctl.gate = null;
    release();
    await Promise.all([first, second]);
    expect(s.repo.writes.map((w) => w.value)).toEqual(['a', 'b']);
    expect(s.repo.writes[1].rev).toBeGreaterThan(s.repo.writes[0].rev);
    expect(s.repo.store.value).toBe('b');
  });

  it('hands out strictly increasing revisions even when the clock does not move', () => {
    const s = setup();
    const revs: number[] = [];
    for (let i = 0; i < 5; i++) {
      s.edit(String(i));
      revs.push(s.engine.revision());
    }
    for (let i = 1; i < revs.length; i++) expect(revs[i]).toBeGreaterThan(revs[i - 1]);
  });

  it('flush with nothing pending writes nothing', async () => {
    const s = setup();
    await s.engine.flush();
    expect(s.repo.writes).toHaveLength(0);
  });

  it('discardPending forgets the change and clears the journal', async () => {
    const s = setup({ journal: true });
    s.edit('a');
    s.engine.discardPending();
    await s.c.advance(AUTOSAVE_DELAY_MS * 2);
    expect(s.repo.writes).toHaveLength(0);
    expect(s.engine.hasPending()).toBe(false);
    expect(s.journalCleared()).toBe(1);
  });
});

describe('autosave engine: failures', () => {
  it('keeps the work dirty on a full disk, reports quota, and retries with backoff until it works', async () => {
    const s = setup();
    s.repo.ctl.fail = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    s.edit('precious');
    await s.c.advance(AUTOSAVE_DELAY_MS + 1);
    expect(s.last()).toBe('error');
    expect(s.failures).toHaveLength(1);
    expect(s.failures[0].quota).toBe(true);
    expect(s.engine.hasPending()).toBe(true);
    await s.c.advance(retryDelay(1) + 1); // first retry
    expect(s.failures).toHaveLength(2);
    expect(s.failures[1].attempt).toBe(2);
    await s.c.advance(retryDelay(2) + 1);
    expect(s.failures).toHaveLength(3);
    expect(s.states).not.toContain('saved');
    // space is freed
    s.repo.ctl.fail = null;
    await s.c.advance(retryDelay(3) + 1);
    expect(s.repo.store.value).toBe('precious');
    expect(s.last()).toBe('saved');
    expect(s.engine.hasPending()).toBe(false);
    // and the retry loop has stopped
    expect(s.c.pending()).toBe(0);
  });

  it('a non-quota error is reported as such', async () => {
    const s = setup();
    s.repo.ctl.fail = new Error('IDB closed');
    s.edit('a');
    await s.engine.flush();
    expect(s.failures[0].quota).toBe(false);
  });

  it('a flush after a failure retries at once (pagehide, switching away)', async () => {
    const s = setup();
    s.repo.ctl.fail = new Error('boom');
    s.edit('a');
    await s.engine.flush();
    expect(s.engine.hasPending()).toBe(true);
    s.repo.ctl.fail = null;
    await s.engine.flush();
    expect(s.repo.store.value).toBe('a');
    expect(s.last()).toBe('saved');
  });

  it('recognises quota errors by name, code and message', () => {
    expect(isQuotaError({ name: 'QuotaExceededError' })).toBe(true);
    expect(isQuotaError({ code: 22 })).toBe(true);
    expect(isQuotaError(new Error('The quota has been exceeded'))).toBe(true);
    expect(isQuotaError(new Error('nope'))).toBe(false);
    expect(isQuotaError(null)).toBe(false);
  });

  it('caps the retry delay', () => {
    expect(retryDelay(1)).toBe(2000);
    expect(retryDelay(2)).toBe(4000);
    expect(retryDelay(50)).toBe(RETRY_MAX_MS);
  });
});

describe('autosave engine: journal', () => {
  it('keeps a synchronous copy while dirty and removes it after a verified save', async () => {
    const s = setup({ journal: true });
    s.edit('a');
    await s.c.advance(JOURNAL_THROTTLE_MS + 1);
    expect(s.journal.map((j) => j.value)).toEqual(['a']);
    expect(s.journalCleared()).toBe(0);
    await s.c.advance(AUTOSAVE_DELAY_MS);
    expect(s.journalCleared()).toBe(1);
  });

  it('keeps the journal when the save failed', async () => {
    const s = setup({ journal: true });
    s.repo.ctl.fail = new Error('x');
    s.edit('a');
    await s.c.advance(AUTOSAVE_DELAY_MS + 1);
    expect(s.journalCleared()).toBe(0);
  });

  it('journalNow does nothing when there are no unsaved changes', async () => {
    const s = setup({ journal: true });
    s.engine.journalNow();
    expect(s.journal).toHaveLength(0);
  });
});

describe('useAutosave: page lifecycle', () => {
  function mount() {
    const calls: string[] = [];
    function Probe() {
      useAutosave({
        onChange: () => void calls.push('change'),
        flush: () => void calls.push('flush'),
        journal: () => void calls.push('journal'),
      });
      return null;
    }
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Probe)));
    return { calls, view: { unmount: () => act(() => root.unmount()) } };
  }

  it('writes the journal and flushes on pagehide, beforeunload and when the tab is hidden; flushes on unmount', () => {
    const { calls, view } = mount();
    window.dispatchEvent(new Event('pagehide'));
    expect(calls).toEqual(['journal', 'flush']);
    calls.length = 0;
    window.dispatchEvent(new Event('beforeunload'));
    expect(calls).toEqual(['journal', 'flush']);
    calls.length = 0;
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toEqual(['journal', 'flush']);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    calls.length = 0;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toEqual([]);
    view.unmount();
    expect(calls).toEqual(['flush']);
  });
});
