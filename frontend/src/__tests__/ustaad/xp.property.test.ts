import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { addEvent, xp } from '../../ustaad/core/progression';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

const emptyDoc = (): ProgressDoc => ({
  schema: 2,
  events: [],
  unlockedLevels: [1],
  profile: { experience: 'beginner', preference: 'text' },
  weeklyGoal: 3,
});

// Small key pools so duplicates are frequent.
const arbAt = fc.integer({ min: 0, max: 3650 }).map((d) => new Date(Date.UTC(2025, 0, 1 + d)).toISOString());
const arbStepKey = fc
  .tuple(fc.constantFrom('l1', 'l2', 'l3'), fc.integer({ min: 0, max: 3 }))
  .map(([l, n]) => `${l}#${n}` as `${string}#${number}`);
const arbLessonKey = fc.constantFrom('l1', 'l2', 'l3', 'l4');

const arbEvent: fc.Arbitrary<ProgressEvent> = fc.oneof(
  fc.record({ k: fc.constant('step' as const), key: arbStepKey, at: arbAt, assisted: fc.boolean() }),
  fc.record({ k: fc.constant('quiz' as const), key: arbStepKey, at: arbAt }),
  fc.record({ k: fc.constant('lesson' as const), key: arbLessonKey, at: arbAt }),
  fc.record({
    k: fc.constant('lesson' as const),
    key: arbLessonKey,
    at: arbAt,
    imported: fc.constant(true as const),
  }),
);
const arbProgressEvents = fc.array(arbEvent, { maxLength: 40 });

function referenceXp(events: ProgressEvent[]): number {
  const first = new Map<string, ProgressEvent>();
  for (const e of events) {
    const id = `${e.k}|${e.key}`;
    if (!first.has(id)) first.set(id, e);
  }
  let total = 0;
  for (const e of first.values()) {
    if (e.k === 'step') total += e.assisted ? 2 : 5;
    else if (e.k === 'quiz') total += 10;
    else total += 20;
  }
  return total;
}

const build = (events: ProgressEvent[]): ProgressDoc => events.reduce(addEvent, emptyDoc());

describe('Feature: ustaad-learning-platform, Property 22: XP matches the reference model and is idempotent', () => {
  it('xp equals the reference model, both via addEvent and via a raw event list with duplicates', () => {
    // **Validates: Requirements 17.1, 17.2, 15.7**
    fc.assert(
      fc.property(arbProgressEvents, (events) => {
        const expected = referenceXp(events);
        expect(xp(build(events))).toBe(expected);
        expect(xp({ ...emptyDoc(), events })).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });

  it('appending an already-present event leaves the doc and xp unchanged', () => {
    // **Validates: Requirements 17.1, 17.2, 15.7**
    fc.assert(
      fc.property(
        arbProgressEvents.filter((e) => e.length > 0),
        fc.nat(),
        arbAt,
        fc.boolean(),
        (events, idx, at, assisted) => {
          const doc = build(events);
          const existing = doc.events[idx % doc.events.length];
          const variant: ProgressEvent =
            existing.k === 'step' ? { ...existing, at, assisted } : { ...existing, at };
          for (const ev of [existing, variant]) {
            const after = addEvent(doc, ev);
            expect(after).toBe(doc);
            expect(after).toEqual(doc);
            expect(xp(after)).toBe(xp(doc));
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('first occurrence wins for a step key seen assisted and unassisted', () => {
    const k = 'l1#0' as const;
    const a = addEvent(addEvent(emptyDoc(), { k: 'step', key: k, at: '2025-01-01T00:00:00Z', assisted: true }), {
      k: 'step', key: k, at: '2025-01-02T00:00:00Z', assisted: false,
    });
    expect(xp(a)).toBe(2);
  });
});
