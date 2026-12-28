// @vitest-environment jsdom
// Feature: ustaad-learning-platform, Property 2: Session and workspace round trip
// **Validates: Requirements 2.4, 11.3, 9.13**
import { beforeEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { assertProperty } from './setup';
import { createMemoryLessonWorkspaceRepo } from '../../ustaad/services/storage/memoryRepo';
import { loadPrefs, savePrefs, type Prefs } from '../../ustaad/services/storage/prefs';
import type { LessonWorkspaceDoc } from '../../ustaad/services/storage/types';

const key = fc.stringMatching(/^[a-z][a-zA-Z0-9_-]{0,8}$/);
const jsonLeaf = fc.oneof(fc.string({ maxLength: 12 }), fc.integer(), fc.boolean(), fc.constant(null));
const jsonObj = fc.dictionary(key, jsonLeaf, { maxKeys: 5 });
const item = fc.record({ id: key, props: jsonObj });

const arbDoc: fc.Arbitrary<LessonWorkspaceDoc> = fc.record({
  lessonId: fc.stringMatching(/^l[0-9]{1,2}$/),
  contentVersion: fc.integer({ min: 1, max: 20 }),
  step: fc.nat({ max: 30 }),
  files: fc.array(fc.record({ name: key, content: fc.string({ maxLength: 60 }) }), { maxLength: 4 }),
  components: fc.array(item, { maxLength: 6 }),
  wires: fc.array(item, { maxLength: 8 }),
  boards: fc.array(item, { maxLength: 3 }),
  savedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2035-01-01'), noInvalidDate: true }).map((d) => d.toISOString()),
});

const arbPrefs: fc.Arbitrary<Prefs> = fc.record({
  lang: fc.constantFrom('en-IN', 'hi-IN', 'ta-IN') as fc.Arbitrary<Prefs['lang']>,
  theme: fc.constantFrom('dark', 'light') as fc.Arbitrary<Prefs['theme']>,
  narration: fc.record({
    auto: fc.boolean(),
    provider: fc.constantFrom('auto', 'sarvam', 'browser') as fc.Arbitrary<Prefs['narration']['provider']>,
    speed: fc.double({ min: 0.5, max: 2, noNaN: true }).filter((n) => n > 0 && !Object.is(n, -0)),
  }),
  wiringDifficulty: fc.constantFrom('guided', 'practice', 'challenge') as fc.Arbitrary<Prefs['wiringDifficulty']>,
  workspaceMode: fc.constantFrom('beginner', 'advanced') as fc.Arbitrary<Prefs['workspaceMode']>,
  projectWorkspaceMode: fc.constantFrom('beginner', 'advanced') as fc.Arbitrary<Prefs['projectWorkspaceMode']>,
  panelSizes: fc.dictionary(key, fc.integer({ min: 0, max: 2000 }), { maxKeys: 4 }),
  lastLesson: fc.option(fc.record({ id: fc.stringMatching(/^l[0-9]{1,2}$/), step: fc.nat({ max: 30 }) }), { nil: null }),
  lastProjectId: fc.option(fc.uuid(), { nil: null }),
  editorFontSize: fc.integer({ min: 12, max: 20 }),
  reduceMotion: fc.constantFrom('system', 'reduce') as fc.Arbitrary<Prefs['reduceMotion']>,
  textScale: fc.constantFrom(100, 115, 130) as fc.Arbitrary<Prefs['textScale']>,
  highContrastFocus: fc.boolean(),
});

describe('Property 2: Session and workspace round trip', () => {
  beforeEach(() => localStorage.clear());

  it('workspace docs saved to the repo load back equal', async () => {
    await fc.assert(
      fc.asyncProperty(arbDoc, async (doc) => {
        const repo = createMemoryLessonWorkspaceRepo();
        await repo.put(doc);
        expect(await repo.get(doc.lessonId)).toEqual(doc);
      }),
      { numRuns: 100 },
    );
  });

  it('prefs saved to localStorage load back equal', () => {
    assertProperty(
      fc.property(arbPrefs, (prefs) => {
        expect(savePrefs(prefs)).toBe(true);
        expect(loadPrefs()).toEqual(prefs);
      }),
    );
  });
});
