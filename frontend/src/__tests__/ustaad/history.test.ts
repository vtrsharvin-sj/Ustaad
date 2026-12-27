import { describe, expect, it } from 'vitest';
import { createHistory } from '../../ustaad/core/history';

const make = (max?: number) => createHistory<number>({ maxDepth: max, equal: (a, b) => a === b });

describe('circuit history', () => {
  it('starts empty: nothing to undo or redo', () => {
    const h = make();
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(false);
    expect(h.undo()).toBeNull();
    expect(h.redo()).toBeNull();
    expect(h.current()).toBeNull();
  });

  it('undoes k edits back to the state from k edits earlier, and redo returns to the latest', () => {
    const h = make();
    [1, 2, 3, 4].forEach((n) => h.record(n));
    expect(h.undo()).toBe(3);
    expect(h.undo()).toBe(2);
    expect(h.canRedo()).toBe(true);
    expect(h.redo()).toBe(3);
    expect(h.redo()).toBe(4);
    expect(h.redo()).toBeNull();
    expect(h.current()).toBe(4);
  });

  it('cannot undo past the first state', () => {
    const h = make();
    h.record(1);
    expect(h.canUndo()).toBe(false);
    expect(h.undo()).toBeNull();
    expect(h.current()).toBe(1);
  });

  it('ignores a record equal to the current state', () => {
    const h = make();
    expect(h.record(1)).toBe(true);
    expect(h.record(1)).toBe(false);
    expect(h.size()).toBe(1);
  });

  it('recording after an undo clears the redo stack', () => {
    const h = make();
    [1, 2, 3].forEach((n) => h.record(n));
    h.undo();
    h.record(9);
    expect(h.canRedo()).toBe(false);
    expect(h.undo()).toBe(2);
    expect(h.redo()).toBe(9);
  });

  it('keeps at most maxDepth states, dropping the oldest', () => {
    const h = make(3);
    [1, 2, 3, 4, 5].forEach((n) => h.record(n));
    expect(h.size()).toBe(3);
    expect(h.undo()).toBe(4);
    expect(h.undo()).toBe(3);
    expect(h.undo()).toBeNull();
  });

  it('defaults to a depth of 100', () => {
    const h = createHistory<number>({ equal: (a, b) => a === b });
    for (let i = 0; i < 150; i++) h.record(i);
    expect(h.size()).toBe(100);
  });

  it('reset starts a new history from the given state', () => {
    const h = make();
    [1, 2].forEach((n) => h.record(n));
    h.reset(7);
    expect(h.current()).toBe(7);
    expect(h.canUndo()).toBe(false);
    h.reset();
    expect(h.current()).toBeNull();
  });
});
