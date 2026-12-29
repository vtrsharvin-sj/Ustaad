// @vitest-environment jsdom
// Task 13.9: topic-complete screen, module/course dialog and achievement notification.
// Validates: Requirements 19.4, 19.5, 19.8, 4.6
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { addEvent } from '../../ustaad/core/progression';
import { moduleStatus, nextTopicAfter, firstTopicOfModule } from '../../ustaad/core/celebration';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';
import type { ProgressDoc } from '../../ustaad/services/storage/types';
import { LESSONS, getLesson } from '../../ustaad/lessons';
import { createTopicCompletion } from '../../ustaad/services/topicCompletion';
import type { Award } from '../../ustaad/services/progressStore';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { TopicCompleteView, type TopicCompleteViewProps } from '../../ustaad/components/Celebration/TopicComplete';
import { ModuleCompleteView, milestoneKind } from '../../ustaad/components/Celebration/ModuleComplete';
import { notifyAchievementUnlocked } from '../../ustaad/components/Celebration/AchievementUnlocked';
import { notifications } from '../../ustaad/services/notifications';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const AT = '2026-01-05T10:00:00.000Z';
function docWith(ids: string[]): ProgressDoc {
  let d = defaultProgressDoc();
  for (const id of ids) d = addEvent(d, { k: 'lesson', key: id, at: AT });
  return d;
}
const award = (p: Partial<Award>): Award => ({ xp: 0, levelsUnlocked: [], lessonsCompleted: [], achievements: [], ...p });

describe('celebration core', () => {
  it('moduleStatus reports real counts and the real next-module rule', () => {
    const s = moduleStatus(docWith(['l1', 'l2', 'l3']), LESSONS, 1);
    expect(s).toMatchObject({ done: 3, total: 10, nextModule: 2, assessmentId: 'l10', assessmentNum: 10, assessmentDone: false, complete: false });
    expect(s.nextRequirements).toEqual({ satisfied: false, lessonsNeeded: 6, challengeDone: false });
    const open = moduleStatus(docWith(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10']), LESSONS, 1);
    expect(open.nextRequirements?.satisfied).toBe(true);
    expect(moduleStatus(docWith([]), LESSONS, 5).nextModule).toBeNull();
  });

  it('nextTopicAfter prefers the following open topic and never a locked or finished one', () => {
    expect(nextTopicAfter(docWith(['l1']), LESSONS, 'l1')?.id).toBe('l2');
    expect(nextTopicAfter(docWith(['l1', 'l2']), LESSONS, 'l1')?.id).toBe('l3');
    // Topic 10 of an unfinished module: Module 2 is still locked, so the suggestion falls back to an open topic.
    expect(nextTopicAfter(docWith(['l10']), LESSONS, 'l10')?.id).toBe('l1');
    expect(firstTopicOfModule(LESSONS, 2)?.id).toBe('l11');
  });
});

describe('topic completion store', () => {
  function make(lessonStart = { lessonId: 'l3' as string | null, startId: 1 }) {
    let sess = lessonStart;
    const sessL = new Set<() => void>();
    const awardL = new Set<(a: Award) => void>();
    let doc = defaultProgressDoc();
    const store = createTopicCompletion({
      onAward: (cb) => { awardL.add(cb); return () => awardL.delete(cb); },
      session: { subscribe: (cb) => { sessL.add(cb); return () => sessL.delete(cb); }, get: () => sess },
      getDoc: () => doc,
      lessons: LESSONS,
    });
    return {
      store,
      emit: (a: Award) => awardL.forEach((l) => l(a)),
      setDoc: (d: ProgressDoc) => { doc = d; },
      restart: (s: { lessonId: string | null; startId: number }) => { sess = s; sessL.forEach((l) => l()); },
    };
  }

  it('sums XP over the topic session and records a completion only for a new lesson event', () => {
    const h = make();
    h.emit(award({ xp: 5 }));
    h.emit(award({ xp: 5 }));
    expect(h.store.getSnapshot().completion).toBeNull();
    h.setDoc(docWith(['l3']));
    h.emit(award({ xp: 30, lessonsCompleted: ['l3'], achievements: ['first-spark'] }));
    const c = h.store.getSnapshot().completion!;
    expect(c.lessonId).toBe('l3');
    expect(c.xp).toBe(40);
    expect(c.achievements).toEqual(['first-spark']);
    expect(c.dialogPending).toBe(false);
  });

  it('does not record a completion on restore or when nothing new was earned', () => {
    const h = make();
    h.emit(award({ xp: 0 }));
    h.restart({ lessonId: 'l3', startId: 2 });
    expect(h.store.getSnapshot().completion).toBeNull();
    expect(h.store.getSnapshot().xp).toBe(0);
  });

  it('restarting a topic discards the old tally; review clears the completion', () => {
    const h = make();
    h.setDoc(docWith(['l3']));
    h.emit(award({ xp: 25, lessonsCompleted: ['l3'] }));
    h.store.markReviewed('l3');
    expect(h.store.getSnapshot().completion).toBeNull();
    h.emit(award({ xp: 0 }));
    expect(h.store.getSnapshot().completion).toBeNull();
    h.restart({ lessonId: 'l4', startId: 3 });
    expect(h.store.getSnapshot()).toEqual({ lessonId: 'l4', xp: 0, completion: null });
  });

  it('flags the module dialog for an unlock, a finished module and the whole course', () => {
    const h = make({ lessonId: 'l10', startId: 1 });
    h.setDoc(docWith(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l10']));
    h.emit(award({ xp: 20, lessonsCompleted: ['l10'], levelsUnlocked: [2] }));
    let c = h.store.getSnapshot().completion!;
    expect(c).toMatchObject({ levelsUnlocked: [2], moduleCompleted: null, dialogPending: true });
    h.store.dismissDialog();
    expect(h.store.getSnapshot().completion!.dialogPending).toBe(false);

    const g = make({ lessonId: 'l9', startId: 1 });
    g.setDoc(docWith(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10']));
    g.emit(award({ xp: 20, lessonsCompleted: ['l9'] }));
    c = g.store.getSnapshot().completion!;
    expect(c.moduleCompleted).toBe(1);
    expect(milestoneKind(c)).toBe('complete');

    const all = make({ lessonId: 'l50', startId: 1 });
    all.setDoc(docWith(LESSONS.map((l) => l.id)));
    all.emit(award({ xp: 20, lessonsCompleted: ['l50'] }));
    expect(milestoneKind(all.store.getSnapshot().completion!)).toBe('course');
  });
});

let host: HTMLDivElement;
let root: Root;
const mount = async (node: React.ReactNode) => { await act(async () => { root.render(<UstaadI18nProvider>{node}</UstaadI18nProvider>); }); };
beforeEach(async () => {
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  notifications.dismissAll();
});

function viewProps(over: Partial<TopicCompleteViewProps> = {}): TopicCompleteViewProps {
  const lesson = getLesson('l3')!;
  return {
    lesson,
    title: 'Topic title',
    review: false,
    xp: 45,
    module: moduleStatus(docWith(['l1', 'l2', 'l3']), LESSONS, 1),
    moduleTitle: 'First Circuit',
    next: { id: 'l4', num: 4, title: 'Next one' },
    achievements: [],
    reducedMotion: false,
    onNext: vi.fn(),
    onReview: vi.fn(),
    onPath: vi.fn(),
    ...over,
  };
}
const byTid = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('TopicCompleteView', () => {
  it('shows the real XP, module progress, skills and next topic, and fires its actions', async () => {
    const p = viewProps({ achievements: ['first-spark'] });
    await mount(<TopicCompleteView {...p} />);
    expect(byTid('topic-done')!.getAttribute('data-variant')).toBe('new');
    expect(byTid('topic-complete-xp')!.textContent).toBe('+45 XP earned in this topic');
    expect(byTid('topic-complete-xp')!.getAttribute('data-xp')).toBe('45');
    const bar = byTid('topic-complete-module')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-valuemax')).toBe('10');
    expect(byTid('topic-complete-rule')!.textContent).toMatch(/6 more Module 1 topics and the Module 1 assessment \(Topic 10\)/);
    expect(byTid('topic-complete-next')!.textContent).toContain('Topic 4');
    expect(byTid('achievement-unlocked')!.getAttribute('data-achievement')).toBe('first-spark');
    expect(byTid('topic-complete-skills')!.querySelectorAll('li').length).toBe(new Set(getLesson('l3')!.skills).size);
    await act(async () => byTid('topic-complete-next-btn')!.click());
    await act(async () => byTid('topic-complete-review')!.click());
    await act(async () => byTid('topic-complete-path')!.click());
    expect(p.onNext).toHaveBeenCalledWith('l4');
    expect(p.onReview).toHaveBeenCalledTimes(1);
    expect(p.onPath).toHaveBeenCalledTimes(1);
  });

  it('says "No new XP" when nothing was awarded', async () => {
    await mount(<TopicCompleteView {...viewProps({ xp: 0 })} />);
    expect(byTid('topic-complete-xp')!.textContent).toBe('No new XP (already earned)');
  });

  it('review variant is quiet: no XP claim, no achievements', async () => {
    await mount(<TopicCompleteView {...viewProps({ review: true, xp: 99, achievements: ['first-spark'] })} />);
    expect(byTid('topic-done')!.getAttribute('data-variant')).toBe('review');
    expect(byTid('topic-complete-xp')).toBeNull();
    expect(byTid('achievement-unlocked')).toBeNull();
    expect(host.textContent).toContain('Topic 3 reviewed');
    expect(host.textContent).not.toMatch(/\+\d+ XP/);
  });

  it('reduced motion renders the static variant', async () => {
    await mount(<TopicCompleteView {...viewProps({ reducedMotion: true })} />);
    expect(byTid('topic-done')!.className).toContain('u-tc--static');
  });

  it('shows the open-state message once the next module rule is met', async () => {
    const m = moduleStatus(docWith(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10']), LESSONS, 1);
    await mount(<TopicCompleteView {...viewProps({ module: m })} />);
    expect(byTid('topic-complete-rule')!.textContent).toBe('Module 2 is unlocked.');
  });
});

describe('ModuleCompleteView', () => {
  const base = { levelsUnlocked: [] as number[], moduleCompleted: null as number | null, courseCompleted: false };
  const comp = (over: Partial<typeof base>) => ({ lessonId: 'l10', xp: 20, achievements: [], dialogPending: true, ...base, ...over });

  it('names the newly unlocked module with its title and objectives', async () => {
    const onStart = vi.fn();
    await mount(<ModuleCompleteView completion={comp({ levelsUnlocked: [2] })} certificateRoute={null} onClose={vi.fn()} onStart={onStart} onCertificate={vi.fn()} />);
    const dlg = byTid('module-complete')!;
    expect(dlg.getAttribute('data-kind')).toBe('unlocked');
    expect(document.body.textContent).toContain('Module 2 unlocked');
    expect(dlg.textContent).toContain('Buttons & Input');
    expect(byTid('module-complete-objectives')!.querySelectorAll('li').length).toBe(4);
    await act(async () => byTid('module-complete-start')!.click());
    expect(onStart).toHaveBeenCalledWith('l11');
  });

  it('closes on Escape', async () => {
    const onClose = vi.fn();
    await mount(<ModuleCompleteView completion={comp({ levelsUnlocked: [2] })} certificateRoute={null} onClose={onClose} onStart={vi.fn()} onCertificate={vi.fn()} />);
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(onClose).toHaveBeenCalled();
  });

  it('module-completed variant counts the module topics', async () => {
    await mount(<ModuleCompleteView completion={comp({ moduleCompleted: 1 })} certificateRoute={null} onClose={vi.fn()} onStart={vi.fn()} onCertificate={vi.fn()} />);
    expect(byTid('module-complete')!.getAttribute('data-kind')).toBe('complete');
    expect(document.body.textContent).toContain('Module 1 complete');
    expect(document.body.textContent).toContain('all 10 topics');
  });

  it('course variant links to the certificate only when that route exists', async () => {
    const c = comp({ courseCompleted: true, moduleCompleted: 5 });
    await mount(<ModuleCompleteView completion={c} certificateRoute={null} onClose={vi.fn()} onStart={vi.fn()} onCertificate={vi.fn()} />);
    expect(byTid('module-complete')!.getAttribute('data-kind')).toBe('course');
    expect(byTid('module-complete-certificate')).toBeNull();
    const onCert = vi.fn();
    await mount(<ModuleCompleteView completion={c} certificateRoute="/certificate" onClose={vi.fn()} onStart={vi.fn()} onCertificate={onCert} />);
    await act(async () => byTid('module-complete-certificate')!.click());
    expect(onCert).toHaveBeenCalled();
  });

  it('renders nothing when there is no milestone', async () => {
    await mount(<ModuleCompleteView completion={comp({})} certificateRoute={null} onClose={vi.fn()} onStart={vi.fn()} onCertificate={vi.fn()} />);
    expect(byTid('module-complete')).toBeNull();
  });
});

describe('achievement notification', () => {
  it('posts a notification that carries the badge, once per achievement', () => {
    notifyAchievementUnlocked('first-spark');
    notifyAchievementUnlocked('first-spark');
    const v = notifications.getSnapshot().visible;
    expect(v).toHaveLength(1);
    expect(v[0].badge).toBe('first-spark');
    expect(v[0].title).toContain('First Spark');
    expect(notifyAchievementUnlocked('nope')).toBe(-1);
  });
});
