// Module-level progress store. It lives outside React because the /editor tutor panel and the
// Ustaad shell are different React subtrees that must share one document.
//
// Responsibilities: load (and migrate) the progress document once, apply progress events
// idempotently through the pure core (addEvent + withUnlocks), persist through ProgressRepo,
// notify subscribers, and report what each batch of events newly awarded.
import { newlyEarned } from '../core/gamification';
import { addEvent, unlockedLevels, withUnlocks, xp, type ProgLesson } from '../core/progression';
import { defaultProgressDoc, loadProgress, type LoadProgressOptions } from './storage/migrations';
import { initStorage } from './storage/db';
import type { ProgressDoc, ProgressEvent, ProgressProfile, Repos } from './storage/types';
import type { ProgressEvent as MachineEvent } from '../core/lessonMachine';
import { LESSONS } from '../lessons';

export interface ProgressSnapshot {
  doc: ProgressDoc;
  /** True until the stored document has been read. */
  loading: boolean;
  /** Set when a save failed. The in-memory document is still current. */
  error: string | null;
}

/** What one recordEvents call newly earned. All zero/empty when every event was already known. */
export interface Award {
  xp: number;
  /** Levels that became unlocked in this call (not previously stored or eligible). */
  levelsUnlocked: number[];
  /** Lesson ids whose lesson event was new. */
  lessonsCompleted: string[];
  /** Achievement ids earned for the first time in this call. */
  achievements: string[];
}

export const NO_AWARD: Award = Object.freeze({ xp: 0, levelsUnlocked: [], lessonsCompleted: [], achievements: [] }) as Award;

export interface ProgressStoreDeps {
  getRepos: () => Promise<Repos>;
  lessons: readonly ProgLesson[];
  now?: () => Date;
  loadOptions?: LoadProgressOptions;
}

export function createProgressStore(deps: ProgressStoreDeps) {
  const now = deps.now ?? (() => new Date());
  let snap: ProgressSnapshot = { doc: defaultProgressDoc(), loading: true, error: null };
  let repos: Repos | null = null;
  let initPromise: Promise<void> | null = null;
  let docLoaded = false;
  let writes: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  const awardListeners = new Set<(a: Award) => void>();

  function publish(next: Partial<ProgressSnapshot>): void {
    snap = { ...snap, ...next };
    listeners.forEach((l) => l());
  }

  /** Persist the latest doc after earlier writes. Failures are reported, never thrown. */
  function persist(doc: ProgressDoc): Promise<void> {
    writes = writes.then(async () => {
      try {
        await (repos as Repos).progress.put(doc);
        if (snap.error) publish({ error: null });
      } catch (e) {
        publish({ error: e instanceof Error ? e.message : 'Progress could not be saved' });
      }
    });
    return writes;
  }

  /** Load the document once. Safe to call many times. */
  function init(): Promise<void> {
    initPromise ??= (async () => {
      try {
        repos = await deps.getRepos();
        const loaded = await loadProgress(repos, deps.loadOptions);
        const doc = withUnlocks(loaded, deps.lessons);
        publish({ doc, loading: false });
        docLoaded = true;
        // Eligible levels the stored doc did not list yet are saved so they stay sticky.
        if (doc !== loaded) await persist(doc);
      } catch (e) {
        publish({ loading: false, error: e instanceof Error ? e.message : 'Progress could not be loaded' });
      }
    })();
    return initPromise;
  }
  /** Retry a failed load. After a successful load it only clears a save error, so unsaved state is never replaced. */
  function retry(): Promise<void> {
    if (docLoaded) {
      if (snap.error) publish({ error: null });
      return Promise.resolve();
    }
    initPromise = null;
    publish({ loading: true, error: null });
    return init();
  }

  /** Apply `next` as the current doc and save it. Returns false when nothing changed. */
  function commit(next: ProgressDoc): boolean {
    if (next === snap.doc) return false;
    publish({ doc: next });
    if (repos) void persist(next);
    return true;
  }

  async function recordEvents(events: readonly MachineEvent[], at?: string): Promise<Award> {
    await init();
    if (!repos || events.length === 0) return NO_AWARD;
    const stamp = at ?? now().toISOString();
    const before = snap.doc;
    let doc = before;
    const newLessons: string[] = [];
    for (const e of events) {
      const ev: ProgressEvent =
        e.k === 'step'
          ? { k: 'step', key: e.key as `${string}#${number}`, at: stamp, assisted: e.assisted }
          : e.k === 'quiz'
            ? { k: 'quiz', key: e.key as `${string}#${number}`, at: stamp }
            : { k: 'lesson', key: e.key, at: stamp };
      const added = addEvent(doc, ev);
      if (added !== doc && ev.k === 'lesson') newLessons.push(ev.key);
      doc = added;
    }
    if (doc === before) return NO_AWARD;
    doc = withUnlocks(doc, deps.lessons);
    const prevLevels = new Set(unlockedLevels(before, deps.lessons));
    const award: Award = {
      xp: xp(doc) - xp(before),
      levelsUnlocked: unlockedLevels(doc, deps.lessons).filter((l) => !prevLevels.has(l)),
      lessonsCompleted: newLessons,
      achievements: newlyEarned(before, doc, deps.lessons),
    };
    commit(doc);
    awardListeners.forEach((l) => l(award));
    return award;
  }

  async function update(fn: (doc: ProgressDoc) => ProgressDoc): Promise<void> {
    await init();
    if (!repos) return;
    commit(fn(snap.doc));
  }

  return {
    init,
    retry,
    getSnapshot: (): ProgressSnapshot => snap,
    subscribe(l: () => void): () => void {
      listeners.add(l);
      void init();
      return () => {
        listeners.delete(l);
      };
    },
    /** Called once per recordEvents batch that earned something. */
    onAward(l: (a: Award) => void): () => void {
      awardListeners.add(l);
      return () => {
        awardListeners.delete(l);
      };
    },
    recordEvents,
    updateProfile(partial: Partial<ProgressProfile>): Promise<void> {
      return update((d) => ({ ...d, profile: { ...d.profile, ...partial } }));
    },
    /** Marks onboarding finished (optionally saving the learner's answers). */
    setOnboarded(partial: Partial<ProgressProfile> = {}, at?: string): Promise<void> {
      const stamp = at ?? now().toISOString();
      return update((d) => ({ ...d, profile: { ...d.profile, ...partial }, onboardedAt: stamp }));
    },
    /** Lessons per week; non-integers and values outside 1..50 are ignored. */
    setWeeklyGoal(n: number): Promise<void> {
      if (!Number.isInteger(n) || n < 1 || n > 50) return Promise.resolve();
      return update((d) => (d.weeklyGoal === n ? d : { ...d, weeklyGoal: n }));
    },
    /**
     * Replace the whole document (Settings import, restore, erase). The caller has already asked the
     * learner to confirm. Levels that the new document makes eligible are unlocked as usual.
     */
    async replaceDoc(next: ProgressDoc): Promise<void> {
      await init();
      if (!repos) return;
      commit(withUnlocks(next, deps.lessons));
      await writes;
    },
    /** Resolves when every queued save has finished (tests, and before navigation away). */
    flush: async (): Promise<void> => {
      await initPromise;
      await writes;
    },
  };
}

export type ProgressStore = ReturnType<typeof createProgressStore>;

/** The shared store used by the app. Initialises lazily on first subscribe or record. */
export const progressStore: ProgressStore = createProgressStore({ getRepos: initStorage, lessons: LESSONS });
