// @vitest-environment jsdom
// Task 7.6: switching Beginner/Advanced persists prefs and never writes to Velxio's simulator/editor stores.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { ModeSwitch } from '../../ustaad/components/Workspace/ModeSwitch';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { loadPrefs, PREFS_KEY } from '../../ustaad/services/storage/prefs';
import { useUstaadLayoutStore } from '../../ustaad/stores/useUstaadLayoutStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useEditorStore } from '../../store/useEditorStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  localStorage.removeItem(PREFS_KEY);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await setUstaadLanguage('en-IN');
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const mount = async (ctx?: 'lesson' | 'project') => {
  await act(async () => {
    root.render(<UstaadI18nProvider><ModeSwitch context={ctx} /></UstaadI18nProvider>);
  });
};
const radio = (name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent?.includes(name))!;

describe('ModeSwitch', () => {
  it('defaults topics to Beginner, switches, and persists to prefs and the layout store', async () => {
    await mount();
    expect(radio('Beginner').getAttribute('aria-checked')).toBe('true');
    await act(async () => { radio('Advanced').click(); });
    expect(radio('Advanced').getAttribute('aria-checked')).toBe('true');
    expect(loadPrefs().workspaceMode).toBe('advanced');
    expect(loadPrefs().projectWorkspaceMode).toBe('advanced');
    expect(useUstaadLayoutStore.getState().workspaceMode).toBe('advanced');
  });

  it('defaults projects to Advanced and stores that choice separately from topics', async () => {
    await mount('project');
    expect(radio('Advanced').getAttribute('aria-checked')).toBe('true');
    await act(async () => { radio('Beginner').click(); });
    expect(loadPrefs().projectWorkspaceMode).toBe('beginner');
    expect(loadPrefs().workspaceMode).toBe('beginner');
    await act(async () => { radio('Advanced').click(); });
    expect(loadPrefs().projectWorkspaceMode).toBe('advanced');
  });

  it('never calls simulator or editor store setters when switching', async () => {
    const simSet = vi.spyOn(useSimulatorStore, 'setState');
    const edSet = vi.spyOn(useEditorStore, 'setState');
    await mount();
    await act(async () => { radio('Advanced').click(); });
    await act(async () => { radio('Beginner').click(); });
    expect(simSet).not.toHaveBeenCalled();
    expect(edSet).not.toHaveBeenCalled();
    simSet.mockRestore();
    edSet.mockRestore();
  });

  it('works as a controlled component and shows the localized hint', async () => {
    const onChange = vi.fn();
    await act(async () => {
      root.render(<UstaadI18nProvider><ModeSwitch value="beginner" onChange={onChange} /></UstaadI18nProvider>);
    });
    await act(async () => { radio('Advanced').click(); });
    expect(onChange).toHaveBeenCalledWith('advanced');
    expect(host.querySelector('[role="status"]')?.textContent).toMatch(/Simple tools/);
  });
});
