// @vitest-environment jsdom
/** EditorPage seams (task 7.1): workspaceMode selects the chrome; 'velxio' is the unchanged default. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
vi.mock('../../simulation/spice/start', () => ({ startSimulation: () => () => {} }));
vi.mock('../../components/editor/CodeEditor', () => ({ CodeEditor: () => null }));
vi.mock('../../components/editor/EditorToolbar', () => ({
  EditorToolbar: () => createElement('div', { 'data-testid': 'full-toolbar' }),
}));
vi.mock('../../components/editor/FileExplorer', () => ({ FileExplorer: () => null }));
vi.mock('../../components/editor/CompilationConsole', () => ({ CompilationConsole: () => null }));
vi.mock('../../components/editor/CompileProgressCard', () => ({ CompileProgressCard: () => null }));
vi.mock('../../components/editor/EditorMenuBar', () => ({ EditorMenuBar: () => null }));
vi.mock('../../components/simulator/SimulatorCanvas', () => ({ SimulatorCanvas: () => null }));
vi.mock('../../components/simulator/SerialMonitor', () => ({ SerialMonitor: () => null }));
vi.mock('../../components/simulator/Oscilloscope', () => ({ Oscilloscope: () => null }));
vi.mock('../../components/layout/AppHeader', () => ({
  AppHeader: () => createElement('header', { 'data-testid': 'app-header' }),
}));
import { EditorPage, type WorkspaceMode } from '../../pages/EditorPage';
import { useUstaadLayoutStore } from '../../ustaad/stores/useUstaadLayoutStore';
import { PREFS_KEY } from '../../ustaad/services/storage/prefs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;

let root: Root | null = null;
async function mount(mode?: WorkspaceMode): Promise<void> {
  window.history.replaceState(null, '', '/learn/l1');
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(createElement(MemoryRouter, null, createElement(EditorPage, mode ? { workspaceMode: mode } : {}))),
  );
}
beforeEach(() => localStorage.removeItem(PREFS_KEY));
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

it("defaults to 'velxio' and renders AppHeader", async () => {
  await mount();
  expect(document.querySelector('[data-testid="app-header"]')).not.toBeNull();
  expect(document.querySelector('[data-velxio-slot="beginner-toolbar"]')).toBeNull();
});

it("'beginner' skips AppHeader, hides the full toolbar and renders the slot", async () => {
  await mount('beginner');
  expect(document.querySelector('[data-testid="app-header"]')).toBeNull();
  expect(document.querySelector('[data-velxio-slot="beginner-toolbar"]')).not.toBeNull();
  expect(document.querySelector('[data-ustaad-hidden-toolbar]')?.hasAttribute('hidden')).toBe(true);
});

it("'advanced' skips AppHeader but keeps the full toolbar visible", async () => {
  await mount('advanced');
  expect(document.querySelector('[data-testid="app-header"]')).toBeNull();
  expect(document.querySelector('.ustaad-advanced-chrome [data-testid="full-toolbar"]')).not.toBeNull();
  expect(document.querySelector('[data-velxio-slot="beginner-toolbar"]')).toBeNull();
});

it('layout store clamps and persists to prefs.panelSizes', () => {
  const s = useUstaadLayoutStore.getState();
  s.setEditorWidthPct(5);
  s.setEditorCollapsed(true);
  expect(useUstaadLayoutStore.getState().editorWidthPct).toBe(20);
  const stored = JSON.parse(localStorage.getItem(PREFS_KEY)!);
  expect(stored.panelSizes.editorWidthPct).toBe(20);
  expect(stored.panelSizes.editorCollapsed).toBe(1);
  s.setEditorCollapsed(false);
});
