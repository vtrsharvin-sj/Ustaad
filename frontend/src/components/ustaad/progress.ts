// Legacy entry point for the /editor tutor panel. Progress now lives in the Ustaad progress
// store (IndexedDB, XP and event based); this file only forwards to it, so the panel and the
// Ustaad pages can never disagree and nothing is awarded twice.
import { progressStore } from '../../ustaad/services/progressStore';

/**
 * Records a completed lesson. Resolves to the XP newly awarded by this call
 * (0 when the lesson was already completed).
 */
export async function completeLesson(id: string): Promise<number> {
  const award = await progressStore.recordEvents([{ k: 'lesson', key: id }]);
  return award.xp;
}
