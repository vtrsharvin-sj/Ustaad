import { lessonSession } from '../../ustaad/services/lessonSession';
import { progressStore } from '../../ustaad/services/progressStore';

/** Open a step with its prerequisites already earned, as on a resumed topic. */
export async function startAt(id: string, step: number): Promise<void> {
  await progressStore.init();
  const doc = progressStore.getSnapshot().doc;
  const events = [...doc.events];
  for (let i = 0; i < step; i++) {
    const key = `${id}#${i}` as `${string}#${number}`;
    if (!events.some((e) => e.k === 'step' && e.key === key)) {
      events.push({ k: 'step', key, at: '2026-01-01T00:00:00Z', assisted: false });
    }
  }
  await progressStore.replaceDoc({ ...doc, events });
  await lessonSession.start(id, step);
}
