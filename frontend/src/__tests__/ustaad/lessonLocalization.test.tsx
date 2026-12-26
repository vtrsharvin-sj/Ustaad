// @vitest-environment jsdom
// Task 19.3: localised topic titles/taglines (Hindi, Tamil) with an English fallback.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import hi from '../../ustaad/lessons/i18n/hi.json';
import ta from '../../ustaad/lessons/i18n/ta.json';
import { LESSONS, getLesson } from '../../ustaad/lessons';
import { localizeLesson } from '../../ustaad/lessons/localize';
import { Dashboard } from '../../ustaad/pages/Dashboard';
import { LessonCard } from '../../ustaad/components/LessonCard/LessonCard';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { progressStore } from '../../ustaad/services/progressStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Entry = { title: string; tagline: string; v: number };
const TABLES: Array<[string, Record<string, Entry>]> = [
  ['hi', hi as Record<string, Entry>],
  ['ta', ta as Record<string, Entry>],
];

/**
 * Protected tokens: code identifiers, pin and part names, board names and numbers.
 * Any token found in the English title or tagline must appear verbatim in the translation.
 * "Serial Monitor" is deliberately not listed: prose may transliterate it.
 */
const PROTECTED: RegExp[] = [
  /\b[A-Za-z_]\w*\(\)/g, // setup(), loop(), tone(), map(), millis(), analogRead() ...
  /\b(?:digitalWrite|digitalRead|analogRead|analogWrite|noTone|INPUT_PULLUP)\b/g,
  /\b(?:int|float|bool|String|delay)\b/g,
  /\b(?:for|while)(?= Loops)\b/g,
  /\b(?:LED|PWM|RGB|NTC|LDR|PIR|DHT22|ESP32|HC-SR04|GND|AI|Twinkle Twinkle)/g,
  /\bArduino(?: (?:Uno|Nano|Mega))?/g,
  /\d+/g, // 5V, 0, 1023, 180, 54 ...
];
function protectedTokens(s: string): string[] {
  const out = new Set<string>();
  for (const re of PROTECTED) for (const m of s.matchAll(re)) out.add(m[0]);
  return [...out];
}

describe('topic text parity', () => {
  it.each(TABLES)('%s has a non-empty title and tagline for every topic at the current content version', (_l, table) => {
    expect(Object.keys(table).sort()).toEqual(LESSONS.map((l) => l.id).sort());
    for (const lesson of LESSONS) {
      const e = table[lesson.id];
      expect(e.title.trim().length, `${lesson.id} title`).toBeGreaterThan(0);
      expect(e.tagline.trim().length, `${lesson.id} tagline`).toBeGreaterThan(0);
      expect(e.v).toBe(lesson.contentVersion);
      // A legitimate "?" ends a question title; corruption shows up as "??" or "?" inside a word.
      expect(e.title + e.tagline).not.toMatch(/\?\?|[\u0900-\u0DFF]\?[\u0900-\u0DFF]/);
      expect(e.title + e.tagline).not.toContain('\uFFFD');
    }
  });

  it.each(TABLES)('%s keeps protected tokens of the English title and tagline verbatim', (_l, table) => {
    const missing: string[] = [];
    for (const lesson of LESSONS) {
      const e = table[lesson.id];
      for (const tok of protectedTokens(lesson.title)) if (!e.title.includes(tok)) missing.push(`${lesson.id} title: ${tok}`);
      for (const tok of protectedTokens(lesson.tagline)) if (!e.tagline.includes(tok)) missing.push(`${lesson.id} tagline: ${tok}`);
    }
    expect(missing).toEqual([]);
  });

  it('hi and ta titles are written in their own script', () => {
    for (const lesson of LESSONS) {
      expect((hi as Record<string, Entry>)[lesson.id].tagline).toMatch(/[\u0900-\u097F]/);
      expect((ta as Record<string, Entry>)[lesson.id].tagline).toMatch(/[\u0B80-\u0BFF]/);
    }
  });
});

describe('localizeLesson', () => {
  const l2 = getLesson('l2')!;
  it('returns English without fallback for en', () => {
    expect(localizeLesson(l2, 'en')).toEqual({ title: l2.title, tagline: l2.tagline, fallback: false });
  });
  it('returns the translation for hi and ta', () => {
    const r = localizeLesson(l2, 'ta');
    expect(r.fallback).toBe(false);
    expect(r.title).toBe((ta as Record<string, Entry>).l2.title);
    expect(localizeLesson(l2, 'hi').title).toBe((hi as Record<string, Entry>).l2.title);
  });
  it('falls back to English when the content version differs', () => {
    const r = localizeLesson({ ...l2, contentVersion: 2 }, 'hi');
    expect(r).toEqual({ title: l2.title, tagline: l2.tagline, fallback: true });
  });
  it('falls back to English when the topic has no translation', () => {
    const r = localizeLesson({ ...l2, id: 'l999' }, 'ta');
    expect(r.fallback).toBe(true);
    expect(r.title).toBe(l2.title);
  });
});

let host: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  act(() => root.unmount());
  host.remove();
  await setUstaadLanguage('en-IN');
});

describe('localised rendering', () => {
  it('the Tamil dashboard shows the Tamil title of the recommended topic and no English marker', async () => {
    await setUstaadLanguage('ta-IN');
    await act(async () => {
      root.render(
        <MemoryRouter>
          <UstaadProviders><Dashboard /></UstaadProviders>
        </MemoryRouter>,
      );
    });
    await act(async () => {
      await progressStore.init();
    });
    const hero = host.querySelector('.u-hero__lesson')?.textContent ?? '';
    expect(hero).toContain((ta as Record<string, Entry>).l1.title);
    expect(hero).not.toContain('What is an LED?');
    expect(host.querySelector('[data-testid="english-marker"]')).toBeNull();
  });

  it('a card shows the English marker when the translation is out of date', async () => {
    await setUstaadLanguage('hi-IN');
    const stale = { ...getLesson('l2')!, contentVersion: 2 };
    await act(async () => {
      root.render(
        <MemoryRouter>
          <UstaadProviders><LessonCard lesson={stale} state="available" /></UstaadProviders>
        </MemoryRouter>,
      );
    });
    expect(host.querySelector('.ulc__title')?.textContent).toBe(stale.title);
    expect(host.querySelector('[data-testid="english-marker"]')?.textContent).toBe('अंग्रेज़ी');
  });

  it('a card shows the Hindi title without a marker', async () => {
    await setUstaadLanguage('hi-IN');
    await act(async () => {
      root.render(
        <MemoryRouter>
          <UstaadProviders><LessonCard lesson={getLesson('l2')!} state="available" /></UstaadProviders>
        </MemoryRouter>,
      );
    });
    expect(host.querySelector('.ulc__title')?.textContent).toBe((hi as Record<string, Entry>).l2.title);
    expect(host.querySelector('[data-testid="english-marker"]')).toBeNull();
  });
});
