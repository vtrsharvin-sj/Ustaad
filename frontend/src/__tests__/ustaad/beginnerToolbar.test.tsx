// @vitest-environment jsdom
/** Beginner toolbar (7.5): tab order contains only real controls; highlight target selection. */
import { afterEach, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BeginnerToolbar } from '../../ustaad/components/Workspace/BeginnerToolbar';
import {
  findHighlightTarget,
  selectHighlightTarget,
  targetNameFor,
} from '../../ustaad/components/Workspace/NextActionHighlight';
import { editorActions } from '../../ustaad/services/editorActions';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

async function mount(extra: Parameters<typeof BeginnerToolbar>[0] = {}) {
  const slot = document.body.appendChild(document.createElement('div'));
  slot.setAttribute('data-velxio-slot', 'beginner-toolbar');
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root!.render(createElement(BeginnerToolbar, extra)));
  return slot;
}

const tabbable = (slot: HTMLElement) =>
  [...slot.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select, textarea, [tabindex]')].filter(
    (e) => e.tabIndex >= 0,
  );

it('renders only Run, Fit and Serial in the tab order (Stop is disabled while idle)', async () => {
  const slot = await mount();
  const order = tabbable(slot).map((e) => e.getAttribute('data-ustaad-target'));
  expect(order).toEqual(['run', 'zoom-fit', 'serial']);
  // Every control shows a text label and an icon.
  for (const b of slot.querySelectorAll('button')) {
    expect(b.textContent?.trim().length).toBeGreaterThan(0);
    expect(b.querySelector('svg')).not.toBeNull();
  }
  expect(slot.textContent).not.toMatch(/oscilloscope|library|import|export|board/i);
});

it('Run and Serial call the editor actions', async () => {
  const run = vi.spyOn(editorActions, 'run').mockImplementation(() => undefined as never);
  const serial = vi.spyOn(editorActions, 'toggleSerial').mockImplementation(() => undefined as never);
  const slot = await mount();
  await act(async () => slot.querySelector<HTMLElement>('[data-ustaad-target="run"]')!.click());
  await act(async () => slot.querySelector<HTMLElement>('[data-ustaad-target="serial"]')!.click());
  expect(run).toHaveBeenCalledOnce();
  expect(serial).toHaveBeenCalledOnce();
  vi.restoreAllMocks();
});

it('renders extension actions after the built-in controls', async () => {
  const onClick = vi.fn();
  const slot = await mount({
    extraActions: [{ id: 'undo', label: 'Undo', icon: createElement('i'), onClick, target: 'undo' }],
  });
  const order = tabbable(slot).map((e) => e.getAttribute('data-ustaad-target'));
  expect(order).toEqual(['run', 'zoom-fit', 'serial', 'undo']);
});

it('highlight target selection skips hidden elements and maps focus to a target name', () => {
  document.body.innerHTML = `
    <div hidden><button data-ustaad-target="run" id="hidden-run"></button></div>
    <button data-ustaad-target="run" id="shown-run"></button>
    <div data-ustaad-target="canvas" id="canvas"></div>`;
  expect(targetNameFor('run')).toBe('run');
  // jsdom has no layout, so supply the size check the browser provides.
  const els = [...document.querySelectorAll('[data-ustaad-target="run"]')];
  const shown = (e: Element) => !e.closest('[hidden]');
  expect(selectHighlightTarget(els, shown)?.id).toBe('shown-run');
  expect(selectHighlightTarget(els, () => false)).toBeNull();
  expect(selectHighlightTarget([], shown)).toBeNull();
  // The default test needs a laid-out box, so nothing is found in jsdom; this must not throw.
  expect(findHighlightTarget('canvas')).toBeNull();
});
