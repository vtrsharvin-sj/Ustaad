// Task 17.12 regressions: Reset circuit brings back deleted topic parts, and the Topic 2 starter layout
// keeps the resistor and LED clear of the board and close together. (Lesson data itself is unchanged.)
import { describe, expect, it } from 'vitest';
import { getLesson } from '../../ustaad/lessons';
import { startingCircuitFor } from '../../ustaad/pages/LessonWorkspace';
import { placedComponents, STARTER_POSITIONS } from '../../ustaad/services/lessonLauncher';

const l4 = getLesson('l4')!;
const comp = (id: string, metadataId: string, x = 0, y = 0) => ({ id, metadataId, x, y, properties: {} }) as never;
const wire = (id: string, bb = false) => ({ id, bb, start: {}, end: {}, waypoints: [], color: 'green' }) as never;

describe('Reset circuit (17.12)', () => {
  it('restores a deleted lesson part at its starting place and keeps the parts on the canvas', () => {
    const current = { components: [comp('r1', 'resistor', 999, 999)], wires: [wire('mine')] };
    const reset = startingCircuitFor(l4, 1, current);
    const ids = (reset.components as unknown as { id: string; metadataId: string; x: number }[]).map((c) => c.id);
    expect(ids.sort()).toEqual(['led1', 'r1']);
    const led = (reset.components as unknown as { id: string; metadataId: string; x: number; y: number }[]).find((c) => c.id === 'led1')!;
    const authored = l4.components.find((c) => c.id === 'led1')!;
    expect(led.metadataId).toBe('led');
    expect([led.x, led.y]).toEqual([authored.x, authored.y]);
    // The resistor the learner moved stays where it is; the board is never added as a part.
    expect((reset.components as unknown as { id: string; x: number }[]).find((c) => c.id === 'r1')!.x).toBe(999);
    expect(ids).not.toContain('arduino-uno');
    // Wires the learner drew go.
    expect(reset.wires).toHaveLength(0);
  });

  it('changes nothing about parts when none were deleted', () => {
    const current = { components: [comp('r1', 'resistor'), comp('led1', 'led')], wires: [] };
    expect(startingCircuitFor(l4, 1, current).components).toBe(current.components);
  });
});

describe('Topic 2 starter layout (17.12)', () => {
  const l2 = getLesson('l2')!;
  const placed = placedComponents('l2', l2.components);
  const at = (id: string) => placed.find((c) => c.id === id)!;
  it('keeps the lesson data unchanged and only moves the starter parts', () => {
    expect(l2.components.find((c) => c.id === 'r1')!.x).toBe(320);
    expect(Object.keys(STARTER_POSITIONS.l2).sort()).toEqual(['led1', 'r1']);
  });
  it('puts the resistor clear of the Uno and the LED close after it', () => {
    const UNO_RIGHT = 277; // the Uno drawing ends at about x = 277 on the canvas
    expect(at('r1').x - UNO_RIGHT).toBeGreaterThanOrEqual(40);
    expect(at('led1').x - at('r1').x).toBeGreaterThan(40);
    expect(at('led1').x - at('r1').x).toBeLessThanOrEqual(90);
  });
});
