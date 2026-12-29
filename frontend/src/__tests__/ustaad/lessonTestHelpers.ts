import { lessonSession } from '../../ustaad/services/lessonSession';
import { progressStore } from '../../ustaad/services/progressStore';

/** Open a step with its prerequisites already earned, as on a resumed topic. */
export async function startAt(id: string, step: number): Promise<void> {
  await progressStore.init();
  const doc = progressStore.getSnapshot().doc;
  // Remove only prerequisite fixtures from a prior test that started further ahead.
  const events = doc.events.filter(e => e.k !== 'lesson' || e.at !== '2026-01-01T00:00:00Z');
  for (let n = 1; n < Number(id.slice(1)); n++) {
    const key = 'l' + n;
    if (!events.some(e => e.k === 'lesson' && e.key === key)) events.push({ k: 'lesson', key, at: '2026-01-01T00:00:00Z' });
  }
  for (let i = 0; i < step; i++) {
    const key = `${id}#${i}` as `${string}#${number}`;
    if (!events.some((e) => e.k === 'step' && e.key === key)) {
      events.push({ k: 'step', key, at: '2026-01-01T00:00:00Z', assisted: false });
    }
  }
  await progressStore.replaceDoc({ ...doc, events });
  await lessonSession.start(id, step);
}
