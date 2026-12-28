// @vitest-environment jsdom
// Task 22.6: authored hints, solutions and circuit explanations in Hindi and Tamil, without the translation
// service. Coverage, English parity with circuits.ts, token preservation, terminology, and the UI using the
// bundled text with /api/ustaad/translate unreachable.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CircuitCompleteView } from '../../ustaad/components/Celebration/CircuitCompleteView';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { getCircuitExplain, circuitExplainKeys } from '../../ustaad/lessons/circuitExplain';
import { circuitLessonIds, getStepCircuit } from '../../ustaad/lessons/circuits';
import {
  bundledExplain,
  bundledExplainText,
  bundledHintText,
  circuitBundle,
  circuitText,
} from '../../ustaad/lessons/circuitText';

const STEPS = circuitLessonIds().flatMap((id) =>
  Array.from({ length: 12 }, (_, s) => s).filter((s) => getStepCircuit(id, s)).map((s) => [id, s] as const),
);
const LANGS = ['hi', 'ta'] as const;
const FORBIDDEN = { hi: /स्तर|पाठ|लेवल/, ta: /நிலை|பாடம்|பாடங்கள்|சவால்/ };

/** Pins, part ids, code and units that must survive translation literally. */
function tokens(s: string): string[] {
  const out = s.match(/\b(?:[A-Z]{2,}[A-Z0-9_]*|[A-Z]+\d+|GPIO \d+|\d+(?:\.\d+)?V|analogWrite\(\)|[a-z]+\d+)\b|\((?:A|C|\+|-|SIG|COM|V\+|AO|SDA)\)|~/g) ?? [];
  return [...new Set(out)];
}

describe('coverage', () => {
  it('there is at least one wire step per circuit topic, 33 in all', () => {
    expect(STEPS).toHaveLength(33);
  });
  it.each(LANGS)('%s: every wire step has its hints, solution and explanation', (lng) => {
    for (const [id, s] of STEPS) {
      const t = circuitText(id, s, lng);
      expect(t, `${id}#${s}`).toBeDefined();
      expect(t!.hints.every((h) => h.trim().length > 0)).toBe(true);
      expect(t!.solution.trim().length).toBeGreaterThan(0);
    }
    for (const key of circuitExplainKeys()) {
      const [id, s] = key.split('/');
      const e = bundledExplain(id, Number(s), lng);
      expect(e?.why && e.expected, key).toBeTruthy();
    }
    // Nothing extra that the English does not have.
    const b = circuitBundle(lng);
    expect(Object.keys(b.concepts).sort()).toEqual(STEPS.map(([id, s]) => `${id}#${s}`).sort());
    expect(Object.keys(b.explain).sort()).toEqual(circuitExplainKeys().map((k) => k.replace('/', '#')).sort());
  });
});

describe('English parity', () => {
  it('the text builder reproduces circuits.ts exactly for every wire step', () => {
    for (const [id, s] of STEPS) {
      const c = getStepCircuit(id, s)!;
      expect(circuitText(id, s, 'en'), `${id}#${s}`).toEqual({ hints: c.hints, solution: c.solution });
    }
  });
});

describe('tokens and terminology', () => {
  it.each(LANGS)('%s: pins, ids, code and units are kept literally', (lng) => {
    for (const [id, s] of STEPS) {
      const en = circuitText(id, s, 'en')!;
      const lo = circuitText(id, s, lng)!;
      for (const [a, b] of [...en.hints.map((h, i) => [h, lo.hints[i]] as const), [en.solution, lo.solution] as const]) {
        for (const tk of tokens(a)) expect(b, `${id}#${s} lost ${tk}`).toContain(tk);
      }
      // Solution lists keep their line structure.
      expect(lo.solution.split('\n').length).toBe(en.solution.split('\n').length);
    }
    for (const key of circuitExplainKeys()) {
      const [id, s] = key.split('/');
      const en = getCircuitExplain(id, Number(s))!;
      const lo = bundledExplain(id, Number(s), lng)!;
      for (const [a, b] of [[en.why, lo.why], [en.expected, lo.expected]]) {
        for (const tk of tokens(a).filter((x) => !/^(LED|LEDs|GND|PWM)$/.test(x) || b.includes(x))) expect(b, `${key} lost ${tk}`).toContain(tk);
      }
    }
  });
  it.each(LANGS)('%s: uses Module/Topic terminology only (no level, lesson or challenge words)', (lng) => {
    const all = JSON.stringify(circuitBundle(lng));
    expect(all).not.toMatch(FORBIDDEN[lng]);
  });
  it.each(LANGS)('%s: text is in the target script, not English', (lng) => {
    const script = lng === 'hi' ? /[\u0900-\u097F]/ : /[\u0B80-\u0BFF]/;
    for (const [id, s] of STEPS) {
      const lo = circuitText(id, s, lng)!;
      for (const h of lo.hints) expect(h, `${id}#${s}`).toMatch(script);
    }
  });
});

describe('bundled-first lookup', () => {
  it('replaces only the generated circuit text, never other text', () => {
    const en = circuitText('l2', 1, 'en')!;
    expect(bundledHintText('l2', 1, en.hints[0], 'hi')).toBe(circuitText('l2', 1, 'hi')!.hints[0]);
    expect(bundledHintText('l2', 1, en.solution, 'ta')).toBe(circuitText('l2', 1, 'ta')!.solution);
    expect(bundledHintText('l2', 1, 'Some other hint', 'hi')).toBeUndefined();
    expect(bundledHintText('l2', 1, en.hints[0], 'en')).toBeUndefined();
    expect(bundledHintText('l3', 0, 'anything', 'hi')).toBeUndefined();
    const ex = getCircuitExplain('l2', 1)!;
    expect(bundledExplainText('l2', 1, ex.why, 'ta', ex)).toBe(bundledExplain('l2', 1, 'ta')!.why);
    expect(bundledExplainText('l2', 1, 'changed text', 'ta', ex)).toBeUndefined();
  });
});

describe('circuit-complete card with the translation service blocked', () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    await setUstaadLanguage('en-IN');
  });
  it.each([['hi-IN', 'hi'], ['ta-IN', 'ta']] as const)('%s: shows the hand-written why and expected text and makes no request', async (pref, lng) => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('blocked'));
    await setUstaadLanguage(pref);
    const ex = getCircuitExplain('l4', 1)!;
    await act(async () => {
      root.render(
        <UstaadI18nProvider>
          <CircuitCompleteView
            celebration={{ id: 1, lessonId: 'l4', step: 1, stage: 'celebrating', xp: 5, why: ex.why, expected: ex.expected }}
            lessonId="l4"
            step={1}
            reducedMotion
            anchor={() => ({ x: 0, y: 0 })}
            onRun={() => {}}
            onDismiss={() => {}}
          />
        </UstaadI18nProvider>,
      );
      await new Promise((r) => setTimeout(r, 20));
    });
    const local = bundledExplain('l4', 1, lng)!;
    expect(host.querySelector('[data-testid="celebration-why"]')?.textContent).toContain(local.why);
    expect(host.querySelector('[data-testid="celebration-expected"]')?.textContent).toContain(local.expected);
    expect(host.textContent).not.toContain(ex.why);
    expect(fetchSpy.mock.calls.filter(([u]) => String(u).includes('/api/ustaad/translate'))).toHaveLength(0);
  });
});
