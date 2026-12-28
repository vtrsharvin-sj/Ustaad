// @vitest-environment jsdom
// Task 3.9: Ustaad routes are registered and every Velxio route still resolves.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

vi.mock('../../pages/EditorPage', () => ({ EditorPage: () => <div>editor-page</div> }));
vi.mock('../../pages/ExamplesPage', () => ({ ExamplesPage: () => <div>examples-page</div> }));
vi.mock('../../pages/ExampleDetailPage', () => ({ ExampleDetailPage: () => <div>example-detail</div> }));
vi.mock('../../pages/ExampleEditorPage', () => ({ ExampleEditorPage: () => <div>example-editor</div> }));
vi.mock('../../pages/ImageToCodePage', () => ({ ImageToCodePage: () => <div>image-to-code</div> }));
vi.mock('../../components/ustaad/UstaadPanel', () => ({ UstaadMount: () => null, UstaadAIPanel: () => <div>tutor-panel</div> }));
// The workspace route starts the topic through the real session; keep the canvas loader out of jsdom.
vi.mock('../../ustaad/services/topicWorkspace', () => ({
  topicWorkspace: { load: async () => true, reset: async () => true, flush: async () => {}, markDirty: () => {} },
}));

import App from '../../App';
import { progressStore } from '../../ustaad/services/progressStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

async function visit(path: string) {
  window.history.pushState({}, '', path);
  await act(async () => {
    root.render(<App />);
  });
  // let lazy chunks resolve
  for (let i = 0; i < 50 && !host.textContent; i++) {
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
  }
}

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('route table', () => {
  it('/ shows the dashboard with a working Start Lesson 1 link', async () => {
    await progressStore.init();
    await progressStore.setOnboarded();
    await visit('/');
    for (let i = 0; i < 50 && !host.querySelector('.u-hero__go'); i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    }
    expect(host.querySelector('.u-hero__greeting')?.textContent).toMatch(/good (morning|afternoon|evening)/i);
    expect(host.querySelector('h1')?.textContent).toBe('Electronics & Arduino');
    expect(host.querySelector('a[href^="/learn/"][href*="simulator=1"]')).toBeTruthy();
    expect(host.querySelector('a.u-hero__go')?.getAttribute('href')).toBe('/learn/l1');
  });

  it('/about shows the credits', async () => {
    await visit('/about');
    expect(host.querySelector('h1')?.textContent).toMatch(/about (&|and) credits/i);
  });

  it.each([
    ['/editor', 'editor-page'],
    ['/examples', 'examples-page'],
    ['/examples/blink-led', 'example-detail'],
    ['/example/blink-led', 'example-editor'],
    ['/tools/image-to-code', 'image-to-code'],
    ['/es/editor', 'editor-page'],
  ])('keeps Velxio route %s', async (path, text) => {
    await visit(path);
    expect(host.textContent).toContain(text);
  });

  it('unknown lesson ids and unknown paths show the Ustaad NotFound', async () => {
    await visit('/learn/nope');
    for (let i = 0; i < 200 && !host.querySelector('h1'); i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    }
    expect(host.querySelector('h1')?.textContent).toMatch(/page not found/i);
    await visit('/definitely/not/a/page');
    expect(host.querySelector('h1')?.textContent).toMatch(/page not found/i);
  }, 20000);

  it('/learn/l1?step=2 opens the lesson workspace and resumes that step', async () => {
    await visit('/learn/l1?step=2');
    expect(host.querySelector('[data-testid="lesson-workspace"]')?.getAttribute('data-lesson-id')).toBe('l1');
    expect(window.location.pathname).toBe('/learn/l1');
    for (let i = 0; i < 50 && !host.textContent?.includes('editor-page'); i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    }
    expect(host.textContent).toContain('editor-page');
    expect(host.textContent).toContain('tutor-panel');
    const { lessonSession } = await import('../../ustaad/services/lessonSession');
    expect(lessonSession.getSnapshot().lesson?.id).toBe('l1');
    expect(lessonSession.getSnapshot().step).toBe(2);
  });
});
