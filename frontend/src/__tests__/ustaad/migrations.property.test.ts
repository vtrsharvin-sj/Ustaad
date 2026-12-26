import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { assertProperty } from './setup';
import { migrateProgress, runMigrations } from '../../ustaad/services/storage/migrations';

const NOW = '2025-01-15T10:00:00.000Z';
const IDS = Array.from({ length: 50 }, (_, i) => `l${i + 1}`);
const OLD_RULE: [number, number][] = [
  [1, 0],
  [2, 70],
  [3, 140],
  [4, 210],
  [5, 280],
];

const arbV1Progress = fc
  .record({
    ids: fc.subarray(IDS),
    unlockAll: fc.boolean(),
  })
  .map(({ ids, unlockAll }) => ({
    completed: Object.fromEntries(ids.map((id) => [id, 10])) as Record<string, number>,
    unlockAll,
  }));

describe('migrations property tests', () => {
  // Feature: ustaad-learning-platform, Property 23: Migrations preserve data and are idempotent
  // **Validates: Requirements 17.7, 18.4**
  it('Property 23: Migrations preserve data and are idempotent', () => {
    assertProperty(
      fc.property(arbV1Progress, (v1) => {
        const doc = migrateProgress(v1, NOW);
        expect(doc.schema).toBe(2);

        const lessons = doc.events.filter((e) => e.k === 'lesson').map((e) => e.key);
        expect([...lessons].sort()).toEqual(Object.keys(v1.completed).sort());

        const points = Object.values(v1.completed).reduce((a, b) => a + b, 0);
        for (const [lvl, min] of OLD_RULE) {
          if (points >= min) expect(doc.unlockedLevels).toContain(lvl);
        }
        expect(doc.unlockedLevels).toContain(1);

        // Idempotent: migrating the result again returns an equal document.
        expect(migrateProgress(doc, NOW)).toEqual(doc);
        // Deterministic with a fixed now.
        expect(runMigrations(v1, 0, NOW)).toEqual(doc);
      }),
    );
  });
});
