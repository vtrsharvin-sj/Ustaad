// Learner progress for Ustaad, stored in localStorage.
// 10 points per completed lesson. Level N (2..5) unlocks at LEVEL_UNLOCK[N] points.

const KEY = 'ustaad-progress-v1';
export const POINTS_PER_LESSON = 10;
export const LEVEL_UNLOCK: Record<number, number> = { 1: 0, 2: 70, 3: 140, 4: 210, 5: 280 };
export const PROGRESS_EVENT = 'ustaad:progress';

export interface Progress {
  completed: Record<string, number>; // lesson id -> points earned
  unlockAll: boolean;
}

export function getProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>;
      return { completed: p.completed ?? {}, unlockAll: !!p.unlockAll };
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return { completed: {}, unlockAll: false };
}

function save(p: Progress): void {
  localStorage.setItem(KEY, JSON.stringify(p));
  window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: p }));
}

export function totalPoints(p: Progress = getProgress()): number {
  return Object.values(p.completed).reduce((a, b) => a + b, 0);
}

/** Records a completed lesson. Returns the points newly awarded (0 if already done). */
export function completeLesson(id: string): number {
  const p = getProgress();
  if (p.completed[id]) return 0;
  p.completed[id] = POINTS_PER_LESSON;
  save(p);
  return POINTS_PER_LESSON;
}

export function setUnlockAll(on: boolean): void {
  const p = getProgress();
  p.unlockAll = on;
  save(p);
}

export function isLevelUnlocked(level: number, p: Progress = getProgress()): boolean {
  return p.unlockAll || totalPoints(p) >= (LEVEL_UNLOCK[level] ?? 0);
}
