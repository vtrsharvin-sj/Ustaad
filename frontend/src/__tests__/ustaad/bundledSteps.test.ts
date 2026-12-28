// @vitest-environment jsdom
// Task 11.16: hand-written Hindi and Tamil step text for Module 1 (topics l1-l10).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUNDLED_STEPS, bundledStep } from '../../ustaad/lessons/bundledSteps';
import { getLesson } from '../../ustaad/lessons';
import { protect } from '../../ustaad/core/translationProtect';
import { parseStepText } from '../../ustaad/core/stepText';
import {
  configureTranslation,
  resetTranslationForTests,
  translateStep,
} from '../../ustaad/services/translationService';
import { createMemoryCacheRepo } from '../../ustaad/services/storage/memoryRepo';

const LANGS = [
  { lang: 'hi-IN' as const, script: /[\u0900-\u097F]/, banned: /स्तर|पाठ|लेवल/ },
  { lang: 'ta-IN' as const, script: /[\u0B80-\u0BFF]/, banned: /நிலை|பாடம்|பாடங்கள்|சவால்/ },
];

describe.each(LANGS)('bundled steps: $lang', ({ lang, script, banned }) => {
  const table = BUNDLED_STEPS[lang];
  const IDS = Object.keys(table).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));

  it('covers at least Module 1 and every entry matches a lesson content version', () => {
    for (let n = 1; n <= 10; n++) expect(IDS).toContain(`l${n}`);
    for (const id of IDS) {
      expect(getLesson(id), id).toBeTruthy();
      expect(table[id]?.v).toBe(getLesson(id)?.contentVersion);
    }
  });

  it('every bundled topic: same step count, tokens preserved, clean text', () => {
    for (const id of IDS) checkTopic(id);
  });

  function checkTopic(id: string) {
    const lesson = getLesson(id)!;
    const entry = table[id]!;
    expect(entry.steps).toHaveLength(lesson.steps.length);
    lesson.steps.forEach((en, i) => {
      const tr = entry.steps[i];
      for (const field of ['heading', 'content'] as const) {
        const text = tr[field];
        const where = `${lang} ${id}#${i}.${field}`;
        expect(text.trim(), where).not.toBe('');
        expect(script.test(text), `${where} has the target script`).toBe(true);
        expect(banned.test(text), `${where} avoids banned terms`).toBe(false);
        expect(text.includes('??') || text.includes('\uFFFD'), `${where} has no mojibake`).toBe(false);
        // Every protected token of the English text appears verbatim.
        const missing = protect(en[field]).tokens.filter((tok) => !text.includes(tok));
        expect(missing, `${where} lost tokens`).toEqual([]);
      }
      // Same structure for the renderer: same block kinds, in order.
      const kinds = (s: string) => parseStepText(s).map((b) => b.kind);
      expect(kinds(tr.content), `${lang} ${id}#${i} block structure`).toEqual(kinds(en.content));
    });
  }
});

describe('translateStep with bundled content', () => {
  const fields = (lessonId: string, contentVersion = 1) => {
    const s = getLesson(lessonId)!.steps[0];
    return { lessonId, step: 0, contentVersion, heading: s.heading, content: s.content };
  };
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    resetTranslationForTests();
    const cache = createMemoryCacheRepo();
    fetchMock = vi.fn(async (_u: unknown, init?: RequestInit) =>
      new Response(JSON.stringify({ translated: `NET: ${JSON.parse(String(init?.body)).text}` }), { status: 200 }),
    );
    configureTranslation({ cache: async () => cache, isOnline: () => true, retryDelayMs: 1, fetchImpl: fetchMock as unknown as typeof fetch });
  });

  it.each(['hi-IN', 'ta-IN'] as const)('%s returns source "bundled" with no request', async (lang) => {
    const r = await translateStep(fields('l1'), lang);
    expect(r.heading.source).toBe('bundled');
    expect(r.content.source).toBe('bundled');
    expect(r.heading.text).toBe(BUNDLED_STEPS[lang].l1!.steps[0].heading);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a version mismatch falls through to the network path', async () => {
    expect(bundledStep('l1', 0, 2, 'hi-IN')).toBeNull();
    const r = await translateStep(fields('l1', 2), 'hi-IN');
    expect(r.heading.source).toBe('network');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('a topic without bundled text, or a missing step, uses the network path', async () => {
    expect(bundledStep('l999', 0, 1, 'ta-IN')).toBeNull();
    expect(bundledStep('l1', 99, 1, 'ta-IN')).toBeNull();
    const r = await translateStep({ lessonId: 'l999', step: 0, contentVersion: 1, heading: 'Heading', content: 'Body text' }, 'ta-IN');
    expect(r.content.source).toBe('network');
  });
});
