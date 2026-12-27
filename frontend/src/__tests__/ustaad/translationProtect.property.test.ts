// Feature: ustaad-learning-platform, Property 12: Protected tokens survive translation
//
// Validates: Requirements 9.9
//
// Reconciliation of the property text with the implementation: `restore` puts tokens back by
// placeholder INDEX, because Hindi and Tamil word order differs from English and a translator
// may move a placeholder. So:
//   - identity translator: restore(translate(protect(t))) === t.
//   - order-preserving translators (upper/lower case, whitespace inside a placeholder):
//     every protected token appears verbatim AND in its original order.
//   - reordering translators (word reversal that keeps placeholders): every protected token
//     appears verbatim exactly once (multiset equality), order is not asserted.
//   - a translator that drops a placeholder: restoreChecked flags it (ok === false), and the
//     caller falls back to the English text.
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  protect,
  restore,
  restoreChecked,
  placeholderIds,
  segment,
} from '../../ustaad/core/translationProtect';

const RUNS = { numRuns: 100 };

// Plain lowercase words that no protection pattern matches (and that do not turn into a
// pattern match when upper-cased).
const WORDS = [
  'connect', 'the', 'to', 'then', 'wire', 'board', 'this', 'with', 'a', 'and', 'next',
  'long', 'leg', 'from', 'power', 'now', 'press', 'button', 'and', 'see', 'it', 'blink',
];
const SNIPPETS = [
  'digitalWrite(13, HIGH)',
  '`void setup()`',
  '5V',
  'GND.1',
  'A0',
  'pin 13',
  'LED',
  'HC-SR04',
  '220\u03A9',
  '1000 Hz',
  '5V \u2192 resistor \u2192 GND',
];
const FENCED = '```\nvoid setup() {\n  pinMode(13, OUTPUT);\n}\n```';

const arbWord = fc.constantFrom(...WORDS);
const arbSnippet = fc.constantFrom(...SNIPPETS);
const arbSentence = fc
  .tuple(
    fc.array(fc.oneof(arbWord, arbSnippet), { minLength: 1, maxLength: 12 }),
    arbSnippet,
  )
  .map(([items, forced]) => [...items, forced].join(' '));
const arbText = fc
  .array(fc.oneof({ weight: 6, arbitrary: arbSentence }, { weight: 1, arbitrary: fc.constant(FENCED) }), {
    minLength: 1,
    maxLength: 5,
  })
  .map((lines) => lines.join('\n'))
  .filter((t) => protect(t).tokens.length > 0);

// ── translators (operate on protected text) ──
type Translator = (s: string) => string;
const identity: Translator = (s) => s;
const reverseWords: Translator = (s) =>
  s.split('\n').map((l) => l.split(' ').reverse().join(' ')).join('\n');
const upper: Translator = (s) => s.toUpperCase();
const lower: Translator = (s) => s.toLowerCase();
const mangle: Translator = (s) => s.replace(/\u27E6(\d+)\u27E7/g, '\u27E6 $1 \u27E7');

/** Each token must occur in `text` after the previous one. */
function inOrder(text: string, tokens: string[]): boolean {
  // Tokens are restored by index; the order of appearance equals the order of first occurrence
  // of the placeholders, which is index order for order-preserving translators.
  let cursor = 0;
  for (const tok of tokens) {
    const at = text.indexOf(tok, cursor);
    if (at < 0) return false;
    cursor = at + tok.length;
  }
  return true;
}

describe('Property 12: Protected tokens survive translation', () => {
  it('identity translator restores the original text exactly', () => {
    fc.assert(
      fc.property(arbText, (text) => {
        const p = protect(text);
        const r = restoreChecked(identity(p.text), p.tokens, p.text);
        expect(r.ok).toBe(true);
        expect(r.text).toBe(text);
        expect(restore(p.text, p.tokens)).toBe(text);
      }),
      RUNS,
    );
  });

  it('order-preserving translators keep every token verbatim and in order', () => {
    fc.assert(
      fc.property(arbText, fc.constantFrom(upper, lower, mangle, identity), (text, tr) => {
        const p = protect(text);
        const r = restoreChecked(tr(p.text), p.tokens, p.text);
        expect(r.ok).toBe(true);
        for (const tok of p.tokens) expect(r.text).toContain(tok);
        expect(inOrder(r.text, p.tokens)).toBe(true);
      }),
      RUNS,
    );
  });

  it('reordering translators keep every token exactly once (multiset equality)', () => {
    fc.assert(
      fc.property(arbText, (text) => {
        const p = protect(text);
        const translated = reverseWords(p.text);
        const r = restoreChecked(translated, p.tokens, p.text);
        expect(r.ok).toBe(true);
        expect(placeholderIds(translated).sort((a, b) => a - b)).toEqual(p.tokens.map((_, i) => i));
        // Remove each token once from the restored text; no token may be missing.
        let rest = r.text;
        // Longest first, so a short token ("13") is not matched inside a longer one.
        for (const tok of [...p.tokens].sort((a, b) => b.length - a.length)) {
          const at = rest.indexOf(tok);
          expect(at).toBeGreaterThanOrEqual(0);
          rest = rest.slice(0, at) + rest.slice(at + tok.length);
        }
        // What remains is only translated prose: no placeholder brackets leak.
        expect(rest).not.toMatch(/[\u27E6\u27E7]/);
      }),
      RUNS,
    );
  });

  it('a dropped placeholder is flagged so the caller can fall back to English', () => {
    fc.assert(
      fc.property(arbText, fc.nat(), (text, pick) => {
        const p = protect(text);
        const victim = pick % p.tokens.length;
        const dropped = p.text.replace(new RegExp(`\\u27E6${victim}\\u27E7`), '');
        expect(restoreChecked(dropped, p.tokens, p.text).ok).toBe(false);
        expect(restoreChecked(dropped, p.tokens).ok).toBe(false);
      }),
      RUNS,
    );
  });

  it('segment() round-trips and never splits inside a placeholder', () => {
    const arbMax = fc.integer({ min: 12, max: 200 });
    // Long texts, including runs of placeholders with no separators (forces the hard split).
    const arbLong = fc
      .tuple(fc.array(arbText, { minLength: 1, maxLength: 6 }), fc.integer({ min: 0, max: 40 }))
      .map(([texts, glued]) => protect(texts.join('\n\n')).text + '\n' + '\u27E60\u27E7'.repeat(glued));
    fc.assert(
      fc.property(arbLong, arbMax, (protectedText, max) => {
        const segs = segment(protectedText, max);
        expect(segs.map((s) => s.text + s.sep).join('')).toBe(protectedText);
        for (const s of segs) {
          expect(s.text.length).toBeLessThanOrEqual(max);
          const opens = (s.text.match(/\u27E6/g) ?? []).length;
          const closes = (s.text.match(/\u27E7/g) ?? []).length;
          expect(opens).toBe(closes);
          expect(s.text.replace(/\u27E6\d+\u27E7/g, '')).not.toMatch(/[\u27E6\u27E7]/);
        }
        expect(segs.flatMap((s) => placeholderIds(s.text))).toEqual(placeholderIds(protectedText));
      }),
      RUNS,
    );
  });
});
