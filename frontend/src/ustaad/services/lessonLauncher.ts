import { clearWorkspaceForStarter } from '../../components/editor/NewProjectDialog';
import { loadExample } from '../../utils/loadExample';
import type { ExampleProject } from '../../data/examples';
import type { LessonV2 } from '../core/types';
import { localizeLesson } from '../lessons/localize';
import { starterFor } from '../lessons/circuits';

/**
 * Loads a lesson's board, parts, wires and sketch into Velxio's stores.
 * Resolves true when the lesson is on the canvas, false when something else
 * took over the workspace while it was loading. Session bookkeeping (which
 * lesson is active, persisting it, stale-load protection) lives in
 * `lessonSession.ts`; use `startLesson` from there to start a lesson.
 */
export async function loadLessonIntoWorkspace(lesson: LessonV2): Promise<boolean> {
  clearWorkspaceForStarter();
  // Parts and Support wires only: wires the learner draws in a wire step are never preloaded.
  const starter = starterFor(lesson, 0);
  return loadExample({
    id: `ustaad-${lesson.id}`,
    title: localizeLesson(lesson, 'en').title, // presentation title (Module N, not Level N)
    description: lesson.tagline,
    category: 'basics',
    difficulty: 'beginner',
    boardType: lesson.board as ExampleProject['boardType'],
    code: lesson.code,
    components: starter.components as ExampleProject['components'],
    wires: starter.wires as ExampleProject['wires'],
    // The DHT22 lesson needs this library; loadExample installs it if missing.
    libraries: lesson.code.includes('<DHT.h>') ? ['DHT sensor library'] : lesson.code.includes('<Servo.h>') ? ['Servo'] : undefined,
  });
}

/** Ask the interim picker to open. */
export function openLessonPicker(): void {
  window.dispatchEvent(new CustomEvent('ustaad:open-picker'));
}
