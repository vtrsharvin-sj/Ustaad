// @vitest-environment jsdom
/** Task 7.4: SplitPane keyboard behaviour, layout store persistence and override, WorkspaceLayout defaults. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SplitPane } from '../../ustaad/components/Workspace/SplitPane';
import { WorkspaceLayout } from '../../ustaad/components/Workspace/WorkspaceLayout';
import {
  TUTOR_WIDTH_MAX,
  TUTOR_WIDTH_MIN,
  useUstaadLayoutStore,
} from '../../ustaad/stores/useUstaadLayoutStore';
import { PREFS_KEY, loadPrefs } from '../../ustaad/services/storage/prefs';
import type { StepType } from '../../ustaad/core/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement;
beforeEach(() => {
  localStorage.removeItem(PREFS_KEY);
  useUstaadLayoutStore.setState({
    editorCollapsed: false,
    explorerCollapsed: false,
    consoleOpen: false,
    editorWidthPct: 45,
    tutorWidthPx: 380,
    userOverride: false,
  });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host.remove();
  root = null;
});

const press = (el: Element, key: string) =>
  act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });

async function mountSplit(value = 380) {
  const calls: number[] = [];
  let interacted = 0;
  let resets = 0;
  await act(async () =>
    root!.render(
      createElement(SplitPane, {
        value,
        min: 280,
        max: 640,
        label: 'Resize',
        onChange: (n: number) => calls.push(n),
        onReset: () => resets++,
        onInteract: () => interacted++,
      }),
    ),
  );
  return { sep: host.querySelector('[role="separator"]')!, calls, get interacted() { return interacted; }, get resets() { return resets; } };
}

it('SplitPane exposes separator semantics', async () => {
  const { sep } = await mountSplit(380);
  expect(sep.getAttribute('aria-orientation')).toBe('vertical');
  expect(sep.getAttribute('aria-valuenow')).toBe('380');
  expect(sep.getAttribute('aria-valuemin')).toBe('280');
  expect(sep.getAttribute('aria-valuemax')).toBe('640');
  expect(sep.getAttribute('tabindex')).toBe('0');
});

it('SplitPane arrows move 16px (panel on the right: left grows), Home/End clamp, Enter resets', async () => {
  const t = await mountSplit(380);
  await press(t.sep, 'ArrowLeft');
  await press(t.sep, 'ArrowRight');
  await press(t.sep, 'Home');
  await press(t.sep, 'End');
  expect(t.calls).toEqual([396, 364, 280, 640]);
  expect(t.interacted).toBe(4);
  await press(t.sep, 'Enter');
  expect(t.resets).toBe(1);
});

it('SplitPane clamps at the bounds', async () => {
  const t = await mountSplit(636);
  await press(t.sep, 'ArrowLeft');
  expect(t.calls).toEqual([640]);
});

it('layout store clamps, persists and flags a manual override', () => {
  const s = useUstaadLayoutStore.getState();
  s.setTutorWidthPx(9999);
  expect(useUstaadLayoutStore.getState().tutorWidthPx).toBe(TUTOR_WIDTH_MAX);
  s.setTutorWidthPx(10);
  expect(useUstaadLayoutStore.getState().tutorWidthPx).toBe(TUTOR_WIDTH_MIN);
  s.setTutorWidthPx(412);
  s.setEditorCollapsed(true);
  const sizes = loadPrefs().panelSizes;
  expect(sizes.tutorWidthPx).toBe(412);
  expect(sizes.editorCollapsed).toBe(1);
  expect(useUstaadLayoutStore.getState().userOverride).toBe(true);
  useUstaadLayoutStore.getState().resetOverride();
  expect(useUstaadLayoutStore.getState().userOverride).toBe(false);
});

it('applyDefaults changes state in memory without persisting or overriding', () => {
  useUstaadLayoutStore.getState().applyDefaults({ editorCollapsed: true, consoleOpen: true });
  const st = useUstaadLayoutStore.getState();
  expect(st.editorCollapsed).toBe(true);
  expect(st.consoleOpen).toBe(true);
  expect(st.userOverride).toBe(false);
  expect(loadPrefs().panelSizes.editorCollapsed).toBeUndefined();
});

async function mountLayout(stepType: StepType, topicKey = 't1', mode: 'beginner' | 'advanced' = 'beginner') {
  await act(async () =>
    root!.render(
      createElement(WorkspaceLayout, {
        mode,
        stepType,
        topicKey,
        main: createElement('div', { 'data-testid': 'main' }),
        tutor: createElement('div', { 'data-testid': 'tutor' }),
      }),
    ),
  );
}

it('WorkspaceLayout applies step defaults until the learner overrides, and a new topic forgets the override', async () => {
  await mountLayout('code');
  expect(useUstaadLayoutStore.getState().editorCollapsed).toBe(false);
  await mountLayout('explain');
  expect(useUstaadLayoutStore.getState().editorCollapsed).toBe(true);
  // Learner opens the editor: the override sticks across steps of this topic.
  const editorBtn = host.querySelector('[data-panel="editor"]')!;
  await act(async () => (editorBtn as HTMLButtonElement).click());
  expect(useUstaadLayoutStore.getState().userOverride).toBe(true);
  expect(useUstaadLayoutStore.getState().editorCollapsed).toBe(false);
  await mountLayout('quiz');
  expect(useUstaadLayoutStore.getState().editorCollapsed).toBe(false);
  // New topic: defaults apply again.
  await mountLayout('quiz', 't2');
  expect(useUstaadLayoutStore.getState().userOverride).toBe(false);
  expect(useUstaadLayoutStore.getState().editorCollapsed).toBe(true);
});

it('WorkspaceLayout leaves advanced mode alone and renders the splitter beside the tutor', async () => {
  await mountLayout('explain', 't1', 'advanced');
  expect(useUstaadLayoutStore.getState().editorCollapsed).toBe(false);
  const sep = host.querySelector('[role="separator"]')!;
  expect(sep.getAttribute('aria-controls')).toBe('uws-tutor');
  expect(host.querySelector('#uws-tutor [data-testid="tutor"]')).not.toBeNull();
  await press(sep, 'ArrowLeft');
  expect(useUstaadLayoutStore.getState().tutorWidthPx).toBe(396);
  expect(loadPrefs().panelSizes.tutorWidthPx).toBe(396);
});
