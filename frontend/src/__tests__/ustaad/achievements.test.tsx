// @vitest-environment jsdom
// Task 13.10: the Achievements page shows only real progress: badges, skills, modules, XP history.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { completedLessonIds, xp as computeXp } from '../../ustaad/core/progression';
import type { ProgressView } from '../../ustaad/hooks/useProgress';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { LESSONS } from '../../ustaad/lessons';
import { Achievements, AchievementsView } from '../../ustaad/pages/Achievements';
import { isShellPath } from '../../ustaad/routes';
import { progressStore } from '../../ustaad/services/progressStore';
import type { ProgressDoc } from '../../ustaad/services/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

async function render(ui: React.ReactNode) {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <UstaadProviders>{ui}</UstaadProviders>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    await progressStore.init();
  });
}

beforeEach(async () => {
  localStorage.clear();
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const text = (sel: string) => host.querySelector(sel)?.textContent ?? null;

describe('Achievements page', () => {
  it('is a shell page, so the nav item is available', () => {
    expect(isShellPath('/achievements')).toBe(true);
  });

  it('empty progress: zeros, six unearned badges with conditions, empty history with a Topic 1 link', async () => {
    await render(<Achievements />);
    expect(host.querySelector('h1')?.textContent).toBe('Achievements');
    expect(text('[data-testid="ach-xp"]')).toBe('0');
    expect(host.querySelectorAll('[data-achievement]')).toHaveLength(6);
    expect(host.querySelectorAll('[data-achievement][data-earned="true"]')).toHaveLength(0);
    expect(host.textContent).toContain('Complete your first step.');
    expect(host.querySelectorAll('[data-skill]').length).toBeGreaterThan(0);
    expect(host.querySelectorAll('[data-module]')).toHaveLength(5);
    expect(host.querySelector('[data-testid="ach-history"]')).toBeNull();
    expect(host.querySelector('a[href="/learn/l1"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="ach-cert"]')?.getAttribute('data-eligible')).toBe('false');
    expect(host.querySelector('a[href="/certificate"]')).toBeNull();
  });

  it('populated: earned badge with a real date, history newest first, XP matches progress', async () => {
    await act(async () => {
      await progressStore.init();
      await progressStore.recordEvents([{ k: 'step', key: 'l1#0', assisted: false }]);
      await progressStore.recordEvents([{ k: 'lesson', key: 'l1' }]);
    });
    await render(<Achievements />);
    const spark = host.querySelector('[data-achievement="first-spark"]')!;
    expect(spark.getAttribute('data-earned')).toBe('true');
    expect(spark.textContent).toContain('Earned on');
    expect(spark.textContent).not.toContain('Imported');
    const rows = host.querySelectorAll('[data-testid="ach-history"] li');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Topic completed');
    expect(rows[1].textContent).toContain('Step completed');
    expect(text('[data-testid="ach-xp"]')).toBe('25');
    const m1 = host.querySelector('[data-module="1"]')!;
    expect(m1.textContent).toContain('1 of 10 topics');
  });

  it('imported-only progress shows no dates and says so', async () => {
    const doc: ProgressDoc = {
      schema: 2,
      events: [
        { k: 'lesson', key: 'l1', at: '2020-01-01T00:00:00.000Z', imported: true },
        { k: 'lesson', key: 'l2', at: '2020-01-01T00:00:00.000Z', imported: true },
      ],
      unlockedLevels: [1],
      profile: { experience: 'beginner', preference: 'hands-on' },
      weeklyGoal: 3,
    };
    const view = {
      doc,
      loading: false,
      error: null,
      xp: computeXp(doc),
      completed: completedLessonIds(doc),
      lessonState: () => 'available',
      setWeeklyGoal: async () => {},
    } as unknown as ProgressView;
    await render(<AchievementsView progress={view} now={new Date('2024-05-05T10:00:00')} />);
    const rows = host.querySelectorAll('[data-testid="ach-history"] li');
    expect(rows.length).toBe(2);
    for (const r of rows) {
      expect(r.getAttribute('data-imported')).toBe('true');
      expect(r.textContent).toContain('Imported from an earlier version');
      expect(r.textContent).not.toMatch(/2020|2024/);
    }
    // Weekly count excludes imported events; the streak is 0.
    expect(text('[data-testid="ach-goal-text"]')).toBe('0 of 3 topics this week');
    expect(text('[data-testid="ach-streak"]')).toBe('0 days');
  });

  it('weekly goal edit persists in the progress document', async () => {
    await render(<Achievements />);
    const five = [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent === '5')!;
    await act(async () => {
      five.click();
      await progressStore.flush();
    });
    expect(progressStore.getSnapshot().doc.weeklyGoal).toBe(5);
    expect(text('[data-testid="ach-goal-text"]')).toMatch(/ of 5 topics this week$/);
  });

  it('completing all topics shows the certificate as ready', async () => {
    await act(async () => {
      await progressStore.init();
      await progressStore.recordEvents(LESSONS.map((l) => ({ k: 'lesson' as const, key: l.id })));
    });
    await render(<Achievements />);
    expect(host.querySelector('[data-testid="ach-cert"]')?.getAttribute('data-eligible')).toBe('true');
    expect(host.querySelectorAll('[data-achievement][data-earned="true"]').length).toBeGreaterThanOrEqual(4);
  });

  it('error state offers Retry', async () => {
    const view = { doc: progressStore.getSnapshot().doc, loading: false, error: 'boom' } as unknown as ProgressView;
    await render(<AchievementsView progress={view} />);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('boom');
    expect(host.textContent).toContain('Retry');
  });
});
