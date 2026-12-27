// Feature: ustaad-learning-platform, Property 11: Translation cache keys respect content version
// **Validates: Requirements 9.5, 9.6, 9.7**
import { beforeEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { translationKey } from '../../ustaad/services/storage/types';
import { createMemoryCacheRepo } from '../../ustaad/services/storage/memoryRepo';
import {
  configureTranslation,
  peekTranslation,
  resetTranslationForTests,
  translateText,
} from '../../ustaad/services/translationService';

const runs = { numRuns: 100 };

const idArb = fc.oneof(
  fc.stringMatching(/^[a-z]{1,3}[0-9]{0,2}$/),
  fc.string({ minLength: 1, maxLength: 8, unit: fc.constantFrom('a', '1', ':', '#', 'v', '-') }),
);
const langArb = fc.constantFrom('en-IN', 'hi-IN', 'ta-IN');
const fieldArb = fc.oneof(fc.constantFrom('heading', 'content'), idArb);
const stepArb = fc.integer({ min: 0, max: 60 });
const verArb = fc.integer({ min: 1, max: 50 });
const textArb = fc.string({ minLength: 1, maxLength: 60 });

const tupleArb = fc.record({ lesson: idArb, step: stepArb, field: fieldArb, lang: langArb, ver: verArb });
type Tuple = { lesson: string; step: number; field: string; lang: string; ver: number };
const keyOf = (t: Tuple) => translationKey(t.lesson, t.step, t.field, t.lang, t.ver);

describe('Property 11: translation cache keys respect content version', () => {
  it('put then get with the same key returns the text', async () => {
    await fc.assert(
      fc.asyncProperty(tupleArb, textArb, async (t, text) => {
        const repo = createMemoryCacheRepo();
        await repo.put(keyOf(t), text);
        expect((await repo.get(keyOf(t)))?.text).toBe(text);
      }),
      runs,
    );
  });

  it('a different version, language, field, step or lesson misses', async () => {
    await fc.assert(
      fc.asyncProperty(tupleArb, tupleArb, textArb, async (a, b, text) => {
        fc.pre(JSON.stringify(a) !== JSON.stringify(b));
        const repo = createMemoryCacheRepo();
        await repo.put(keyOf(a), text);
        expect(await repo.get(keyOf(b))).toBeUndefined();
        expect(await repo.get(translationKey(a.lesson, a.step, a.field, a.lang, a.ver + 1))).toBeUndefined();
      }),
      runs,
    );
  });

  it('distinct tuples give distinct keys (ids may contain : and #)', () => {
    fc.assert(
      fc.property(tupleArb, tupleArb, (a, b) => {
        fc.pre(JSON.stringify(a) !== JSON.stringify(b));
        expect(keyOf(a)).not.toBe(keyOf(b));
      }),
      { numRuns: 300 },
    );
    expect(translationKey('a:1', 2, 'f', 'hi-IN', 1)).not.toBe(translationKey('a', 1, '2:f', 'hi-IN', 1));
  });

  describe('translationService', () => {
    beforeEach(() => resetTranslationForTests());

    it('caches by key: same key makes no request, version+1 makes one', async () => {
      await fc.assert(
        fc.asyncProperty(tupleArb, async (t) => {
          resetTranslationForTests();
          let calls = 0;
          configureTranslation({
            cache: async () => repo,
            isOnline: () => true,
            fetchImpl: (async () => {
              calls++;
              return new Response(JSON.stringify({ translated: 'नमस्ते दुनिया' }), { status: 200 });
            }) as typeof fetch,
          });
          const repo = createMemoryCacheRepo();
          const text = 'Hello wonderful world';
          const k = keyOf(t);
          const first = await translateText(text, 'hi-IN', { key: k });
          expect(first.source).toBe('network');
          expect(calls).toBe(1);
          expect(peekTranslation(k)).toBe(first.text);
          const second = await translateText(text, 'hi-IN', { key: k });
          expect(second.source).toBe('cache');
          expect(second.text).toBe(first.text);
          expect(calls).toBe(1);
          const bumped = translationKey(t.lesson, t.step, t.field, t.lang, t.ver + 1);
          const third = await translateText(text, 'hi-IN', { key: bumped });
          expect(third.source).toBe('network');
          expect(calls).toBe(2);
        }),
        runs,
      );
    });
  });
});
