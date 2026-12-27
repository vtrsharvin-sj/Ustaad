// @vitest-environment jsdom
// Task 7.3: workspace header (breadcrumb, Run/Stop wiring, save status, help dialog, activity line).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';

const actions = vi.hoisted(() => ({
  compile: vi.fn(), run: vi.fn(), stop: vi.fn(), resetBoard: vi.fn(), toggleConsole: vi.fn(),
  zoomToFit: vi.fn(), zoomIn: vi.fn(), zoomOut: vi.fn(), toggleSerial: vi.fn(), isReady: vi.fn(() => true),
}));
vi.mock('../../ustaad/services/editorActions', () => ({ editorActions: actions }));

import { WorkspaceTopBar } from '../../ustaad/components/Workspace/WorkspaceTopBar';
import { SaveStatus } from '../../ustaad/components/Workspace/SaveStatus';
import { activityAt, nextActivity } from '../../ustaad/components/Workspace/activity';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage, ustaadI18n } from '../../ustaad/i18n/instance';
import { getLesson } from '../../ustaad/lessons';
import { localizeLesson } from '../../ustaad/lessons/localize';
import { saveStatus } from '../../ustaad/services/saveStatus';
import { useSimulatorStore } from '../../store/useSimulatorStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const lesson = getLesson('l2')!;

beforeEach(async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  vi.clearAllMocks();
  actions.isReady.mockReturnValue(true);
  useSimulatorStore.setState({ running: false });
  saveStatus.reset();
  await setUstaadLanguage('en-IN');
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const renderBar = async (props: Parameters<typeof WorkspaceTopBar>[0] = { lesson, step: 1 }) => {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <UstaadI18nProvider>
          <WorkspaceTopBar {...props} />
        </UstaadI18nProvider>
      </MemoryRouter>,
    );
  });
};
const button = (name: RegExp) =>
  Array.from(host.querySelectorAll('button')).find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))!;

describe('breadcrumb', () => {
  it('shows module, topic and title, with the module linking to its place on the learning path', async () => {
    await renderBar();
    const nav = host.querySelector('nav[aria-label]')!;
    expect(nav.textContent).toContain('Module 1');
    expect(nav.textContent).toContain(`Topic ${lesson.num}`);
    expect(nav.textContent).toContain(localizeLesson(lesson, 'en').title);
    const link = nav.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/learn#level-1');
    expect(nav.querySelector('[aria-current="page"]')).not.toBeNull();
  });

  it('uses Tamil module/topic terms and the localised topic title', async () => {
    await setUstaadLanguage('ta-IN');
    await renderBar();
    const text = host.querySelector('nav')!.textContent!;
    expect(text).toContain(ustaadI18n.t('dashboard.modules.label', { n: 1 }));
    expect(text).toContain(ustaadI18n.t('lesson.number', { num: lesson.num }));
    expect(text).toContain(localizeLesson(lesson, 'ta').title);
    expect(text).not.toContain('Module');
  });
});

describe('step progress and activity line', () => {
  it('shows the activity for the current step and leaves step progress to the tutor panel', async () => {
    await renderBar({ lesson, step: 1 });
    expect(host.textContent).not.toContain(`Step 2 of ${lesson.steps.length}`);
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    const now = ustaadI18n.t(`workspace.activity.${activityAt(lesson, 1)}`);
    expect(host.querySelector('.u-ws__meta')!.textContent).toContain(now);
  });

  it('derives activities from step and topic kind', () => {
    expect(activityAt(lesson, lesson.steps.length)).toBe('done');
    expect(nextActivity(lesson, lesson.steps.length - 1)).toBeNull();
    const assessment = getLesson('l10')!;
    const quizIdx = assessment.steps.findIndex((s) => s.type === 'quiz');
    expect(quizIdx).toBeGreaterThanOrEqual(0);
    expect(activityAt(assessment, quizIdx)).toBe('assessment');
    expect(['explain', 'wire', 'code', 'run', 'quiz']).toContain(activityAt(lesson, 0));
  });
});

describe('Run and Stop', () => {
  it('Run calls editorActions.run and is disabled until the editor is ready', async () => {
    await renderBar();
    await act(async () => { button(/^Run$/).click(); });
    expect(actions.run).toHaveBeenCalledTimes(1);

    actions.isReady.mockReturnValue(false);
    act(() => root.unmount());
    root = createRoot(host);
    await renderBar();
    expect(button(/^Run$/).hasAttribute('disabled')).toBe(true);
  });

  it('shows Stop while the simulation is running and calls editorActions.stop', async () => {
    useSimulatorStore.setState({ running: true });
    await renderBar();
    expect(Array.from(host.querySelectorAll('button')).some((b) => b.textContent === 'Run')).toBe(false);
    await act(async () => { button(/^Stop$/).click(); });
    expect(actions.stop).toHaveBeenCalledTimes(1);
    expect(actions.run).not.toHaveBeenCalled();
  });
});

describe('save status', () => {
  it('shows nothing until a status is reported, then follows the store', async () => {
    await act(async () => { root.render(<UstaadI18nProvider><SaveStatus /></UstaadI18nProvider>); });
    expect(host.querySelector('.u-save')).toBeNull();
    for (const [state, text] of [['saving', 'Saving'], ['saved', 'Saved'], ['offline', 'Offline'], ['error', 'Not saved']] as const) {
      await act(async () => { saveStatus.set(state); });
      const el = host.querySelector('.u-save')!;
      expect(el.getAttribute('data-state')).toBe(state);
      expect(el.textContent).toContain(text);
    }
    await act(async () => { saveStatus.reset(); });
    expect(host.querySelector('.u-save')).toBeNull();
  });
});

describe('help dialog', () => {
  it('opens with topic help and keyboard shortcuts, and closes with Escape', async () => {
    await renderBar();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => { button(/^Help$/).click(); });
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain(localizeLesson(lesson, 'en').title);
    expect(dialog.textContent).toContain('Keyboard shortcuts');
    expect(dialog.querySelectorAll('kbd').length).toBeGreaterThan(3);
    expect(dialog.querySelectorAll('ol li').length).toBe(lesson.steps.length);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('settings menu', () => {
  it('offers a real theme toggle and narration toggle', async () => {
    await renderBar();
    await act(async () => { button(/Workspace settings/).click(); });
    const items = Array.from(document.querySelectorAll('[role="menuitem"]')).map((e) => e.textContent);
    expect(items.some((t) => /theme/i.test(t ?? ''))).toBe(true);
    expect(items.some((t) => /narration/i.test(t ?? ''))).toBe(true);
  });
});
