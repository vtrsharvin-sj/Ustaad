import { clearWorkspaceForStarter } from '../../components/editor/NewProjectDialog';
import { loadExample } from '../../utils/loadExample';
import type { ExampleProject } from '../../data/examples';
import type { LessonV2 } from '../core/types';
import { localizeLesson } from '../lessons/localize';
import { completeWiresOf, starterFor } from '../lessons/circuits';

/**
 * Loads a lesson's board, parts, wires and sketch into Velxio's stores.
 * Resolves true when the lesson is on the canvas, false when something else
 * took over the workspace while it was loading. Session bookkeeping (which
 * lesson is active, persisting it, stale-load protection) lives in
 * `lessonSession.ts`; use `startLesson` from there to start a lesson.
 */
/**
 * Where a topic's parts start on the canvas when the authored position is awkward. Lesson data (and its v1
 * regression fixture) is unchanged; only the starting canvas differs. Task 17.12: in Topic 2 the resistor
 * touched the Uno's header and the LED sat far from it, so the learner had to drag parts before wiring.
 */
export const STARTER_POSITIONS: Readonly<Record<string, Readonly<Record<string, { x: number; y: number }>>>> = {
  l2: { r1: { x: 340, y: 100 }, led1: { x: 410, y: 80 } },
};

/** The topic's parts with starter positions applied. */
export function placedComponents<T extends { id: string; x: number; y: number }>(lessonId: string, components: readonly T[]): T[] {
  const pos = STARTER_POSITIONS[lessonId];
  return components.map((c) => (pos?.[c.id] ? { ...c, ...pos[c.id] } : c));
}

export async function loadLessonIntoWorkspace(lesson: LessonV2): Promise<boolean> {
  clearWorkspaceForStarter();
  // Parts and Support wires only: wires the learner draws in a wire step are never preloaded.
  const starter = starterFor(lesson, 0);
  starter.components = placedComponents(lesson.id, starter.components);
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

/**
 * Loads a topic's complete circuit (every part and every wire, including the ones the learner builds)
 * with its sketch. Used by project templates (task 15.7). Resolves like loadLessonIntoWorkspace.
 */
export async function loadCompleteLessonCircuit(lesson: LessonV2): Promise<boolean> {
  clearWorkspaceForStarter();
  const wires = completeWiresOf(lesson);
  return loadExample({
    id: `ustaad-template-${lesson.id}`,
    title: localizeLesson(lesson, 'en').title,
    description: lesson.tagline,
    category: 'basics',
    difficulty: 'beginner',
    boardType: lesson.board as ExampleProject['boardType'],
    code: lesson.code,
    components: lesson.components as ExampleProject['components'],
    wires: wires as ExampleProject['wires'],
    libraries: lesson.code.includes('<DHT.h>') ? ['DHT sensor library'] : lesson.code.includes('<Servo.h>') ? ['Servo'] : undefined,
  });
}

/** Ask the interim picker to open. */
export function openLessonPicker(): void {
  window.dispatchEvent(new CustomEvent('ustaad:open-picker'));
}
