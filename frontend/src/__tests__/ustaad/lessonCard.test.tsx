// @vitest-environment jsdom
// Task 5.11: lesson card renders its four states with the right action, link and ARIA.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { LessonCard, LessonCardSkeleton } from '../../ustaad/components/LessonCard/LessonCard';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { getLesson } from '../../ustaad/lessons';
import type { LessonState } from '../../ustaad/core/progression';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const lesson = getLesson('l2')!;
const challenge = getLesson('l10')!;

async function render(node: React.ReactNode) {
  await setUstaadLanguage('en-IN');
  await act(async () => {
    root.render(
      <MemoryRouter>
        <UstaadI18nProvider>{node}</UstaadI18nProvider>
      </MemoryRouter>,
    );
  });
}
const card = () => host.querySelector('article') as HTMLElement;
const link = () => host.querySelector('a') as HTMLAnchorElement | null;

describe('LessonCard', () => {
  it('available: Start link to step 0, no progress bar', async () => {
    await render(<LessonCard lesson={lesson} state="available" />);
    expect(card().dataset.state).toBe('available');
    expect(link()!.getAttribute('href')).toBe(`/learn/${lesson.id}?step=0`);
    expect(link()!.textContent).toContain('Start');
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    expect(host.textContent).toContain(lesson.title);
    expect(host.textContent).toMatch(/~\d+ min/);
    expect(host.textContent).toContain(`${lesson.steps.length} steps`);
    expect(host.textContent).toContain('Uno');
  });

  it('active: Resume link to the saved step with step n of m', async () => {
    await render(<LessonCard lesson={lesson} state="active" resumeStep={2} />);
    expect(link()!.getAttribute('href')).toBe(`/learn/${lesson.id}?step=2`);
    expect(link()!.textContent).toContain('Resume');
    expect(host.textContent).toContain(`Step 3 of ${lesson.steps.length}`);
    expect(host.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('active: clamps a stale resume step into range', async () => {
    await render(<LessonCard lesson={lesson} state="active" resumeStep={99} />);
    expect(link()!.getAttribute('href')).toBe(`/learn/${lesson.id}?step=${lesson.steps.length - 1}`);
  });

  it('completed: Review link to step 0 and a Completed badge', async () => {
    await render(<LessonCard lesson={lesson} state="completed" resumeStep={3} />);
    expect(link()!.getAttribute('href')).toBe(`/learn/${lesson.id}?step=0`);
    expect(link()!.textContent).toContain('Review');
    expect(host.textContent).toContain('Completed');
  });

  it('locked: no link or button, aria-disabled, described by the real condition', async () => {
    await render(
      <LessonCard
        lesson={getLesson('l11')!}
        state="locked"
        unlockInfo={{ level: 2, prevLevel: 1, lessonsNeeded: 5, challengeDone: false, challengeLessonId: 'l10', satisfied: false }}
      />,
    );
    expect(link()).toBeNull();
    expect(host.querySelector('button')).toBeNull();
    expect(card().getAttribute('aria-disabled')).toBe('true');
    const desc = document.getElementById(card().getAttribute('aria-describedby')!);
    expect(desc?.textContent).toBe('Complete 5 more Module 1 topics and the Module 1 assessment (Topic 10)');
  });

  it('locked: singular lesson text and challenge-only text', async () => {
    await render(
      <LessonCard
        lesson={getLesson('l11')!}
        state="locked"
        unlockInfo={{ level: 2, prevLevel: 1, lessonsNeeded: 1, challengeDone: true, challengeLessonId: 'l10', satisfied: false }}
      />,
    );
    expect(host.textContent).toContain('Complete 1 more Module 1 topic');
    expect(host.textContent).not.toContain('topics');
    await render(
      <LessonCard
        lesson={getLesson('l11')!}
        state="locked"
        unlockInfo={{ level: 2, prevLevel: 1, lessonsNeeded: 0, challengeDone: false, challengeLessonId: 'l10', satisfied: false }}
      />,
    );
    expect(host.textContent).toContain('Complete the Module 1 assessment (Topic 10)');
  });

  it('shows the Module Assessment badge only for assessment topics', async () => {
    await render(<LessonCard lesson={challenge} state="available" />);
    expect(host.textContent).toContain('Module Assessment');
    await render(<LessonCard lesson={lesson} state="available" />);
    expect(host.textContent).not.toContain('Module Assessment');
  });

  it('every state is distinct in the DOM', async () => {
    const seen = new Set<string>();
    for (const s of ['completed', 'active', 'available', 'locked'] as LessonState[]) {
      await render(<LessonCard lesson={lesson} state={s} unlockInfo={null} />);
      seen.add(`${card().className}|${link()?.textContent ?? 'nolink'}`);
    }
    expect(seen.size).toBe(4);
  });

  it('skeleton is hidden from assistive tech', async () => {
    await render(<LessonCardSkeleton />);
    expect(card === undefined).toBe(false);
    expect(host.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
