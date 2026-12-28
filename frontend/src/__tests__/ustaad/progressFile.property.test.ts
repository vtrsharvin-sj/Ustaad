// @vitest-environment jsdom
// Feature: ustaad-learning-platform, Property 24: Progress export and import
// **Validates: Requirements 18.8, 18.9**
import { beforeAll, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { assertProperty, NUM_RUNS } from './setup';
import {
  buildProgressFile,
  compareImport,
  parseProgressFile,
  serializeProgressFile,
} from '../../ustaad/services/progressFile';
import { applyProgressImport } from '../../ustaad/services/dataTools';
import { progressStore } from '../../ustaad/services/progressStore';
import { initStorage, resetStorageForTests } from '../../ustaad/services/storage/db';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

const iso = fc.date({ min: new Date('2024-01-01'), max: new Date('2030-12-31'), noInvalidDate: true }).map((d) => d.toISOString());
const lessonId = fc.integer({ min: 1, max: 50 }).map((n) => `l${n}`);
const stepKey = fc.tuple(lessonId, fc.nat({ max: 20 })).map(([l, s]) => `${l}#${s}` as `${string}#${number}`);
const arbEvent: fc.Arbitrary<ProgressEvent> = fc.oneof(
  fc.record({ k: fc.constant('step' as const), key: stepKey, at: iso, assisted: fc.boolean() }),
  fc.record({ k: fc.constant('quiz' as const), key: stepKey, at: iso }),
  fc.record({ k: fc.constant('lesson' as const), key: lessonId, at: iso }),
  fc.record({ k: fc.constant('lesson' as const), key: lessonId, at: iso, imported: fc.constant(true as const) }),
);
export const arbProgressDoc: fc.Arbitrary<ProgressDoc> = fc.record(
  {
    schema: fc.constant(2 as const),
    events: fc.array(arbEvent, { maxLength: 40 }),
    unlockedLevels: fc.uniqueArray(fc.integer({ min: 1, max: 5 }), { minLength: 1, maxLength: 5 }),
    profile: fc.record(
      {
        displayName: fc.string({ maxLength: 60 }),
        experience: fc.constantFrom('beginner', 'some', 'programmer') as fc.Arbitrary<ProgressDoc['profile']['experience']>,
        preference: fc.constantFrom('text', 'voice', 'hands-on') as fc.Arbitrary<ProgressDoc['profile']['preference']>,
      },
      { requiredKeys: ['experience', 'preference'] },
    ),
    onboardedAt: iso,
    weeklyGoal: fc.integer({ min: 1, max: 50 }),
  },
  { requiredKeys: ['schema', 'events', 'unlockedLevels', 'profile', 'weeklyGoal'] },
);

/** Every way a file can be wrong: not JSON, wrong kind, wrong schema, or a damaged document. */
const arbBadText: fc.Arbitrary<unknown> = fc.oneof(
  fc.string({ maxLength: 40 }).filter((s) => {
    try {
      JSON.parse(s);
      return false;
    } catch {
      return true;
    }
  }),
  fc.constant(42),
  fc.constant(null),
  arbProgressDoc.map((d) => JSON.stringify({ app: 'ustaad', kind: 'projects', schema: 2, data: d })),
  arbProgressDoc.map((d) => JSON.stringify({ app: 'other', kind: 'progress', schema: 2, data: d })),
  fc.tuple(arbProgressDoc, fc.integer().filter((n) => n !== 2)).map(([d, s]) => JSON.stringify({ app: 'ustaad', kind: 'progress', schema: s, data: d })),
  fc.tuple(arbProgressDoc, fc.constantFrom('events', 'profile', 'weeklyGoal', 'unlockedLevels'), fc.constantFrom('x', -1, 99, { a: 1 })).map(
    ([d, k, v]) => JSON.stringify({ app: 'ustaad', kind: 'progress', schema: 2, data: { ...d, [k]: k === 'events' ? [{ k: 'step', key: 7 }] : v } }),
  ),
);

beforeAll(() => {
  resetStorageForTests();
});

describe('Property 24: progress export and import', () => {
  it('importing an exported file yields an equal document', () => {
    assertProperty(
      fc.property(arbProgressDoc, (doc) => {
        const parsed = parseProgressFile(serializeProgressFile(buildProgressFile(doc)));
        expect(parsed.ok).toBe(true);
        if (parsed.ok) expect(parsed.file.data).toEqual(doc);
      }),
    );
  });

  it('a malformed or wrongly typed file returns an error without throwing', () => {
    assertProperty(
      fc.property(arbBadText, (text) => {
        let r: ReturnType<typeof parseProgressFile> | undefined;
        expect(() => {
          r = parseProgressFile(text);
        }).not.toThrow();
        expect(r?.ok).toBe(false);
      }),
    );
  });

  it('rejecting a bad file leaves stored progress unchanged; applying a good one backs up first', async () => {
    await fc.assert(
      fc.asyncProperty(arbProgressDoc, arbBadText, async (incoming, bad) => {
        // progressStore is a singleton bound to the first storage it opened, so one storage is used throughout.
        const repos = await initStorage();
        await progressStore.init();
        await progressStore.flush();
        const before = structuredClone(progressStore.getSnapshot().doc);
        const storedBefore = structuredClone(await repos.progress.get());
        expect(parseProgressFile(bad).ok).toBe(false);
        expect(progressStore.getSnapshot().doc).toEqual(before);
        expect(await repos.progress.get()).toEqual(storedBefore);

        const cmp = compareImport(before, incoming);
        expect(cmp.before.topics).toBeGreaterThanOrEqual(0);
        await applyProgressImport(incoming);
        const keys = await repos.progress.listBackupKeys();
        expect(keys.some((k) => k.startsWith('import-'))).toBe(true);
        // Stored events and profile are the imported ones (unlocks may grow by the normal rule).
        const stored = await repos.progress.get();
        expect(stored?.events).toEqual(incoming.events);
        expect(stored?.profile).toEqual(incoming.profile);
      }),
      { numRuns: Math.min(NUM_RUNS, 100) },
    );
  });
});
