import { describe, expect, it } from 'vitest';
import { needsTranslation, protect, restore, restoreChecked, segment } from '../../ustaad/core/translationProtect';

const tokensOf = (s: string) => protect(s).tokens;

describe('protect', () => {
  it('protects function calls, identifiers and constants', () => {
    const t = tokensOf('Call digitalWrite(13, HIGH) after you set ledPin to OUTPUT, then use Serial.begin.');
    expect(t).toEqual(expect.arrayContaining(['digitalWrite(13, HIGH)', 'ledPin', 'OUTPUT', 'Serial.begin']));
  });

  it('protects pins, including GND.1 and "pin 13" (number only)', () => {
    const p = protect('Connect 5V and GND.1 to A0, then use pin 13 and GPIO2.');
    expect(p.tokens).toEqual(expect.arrayContaining(['5V', 'GND.1', 'A0', '13', 'GPIO2']));
    expect(p.text).toContain('pin \u27E6');
  });

  it('protects component names and units', () => {
    const t = tokensOf('A 220Ω resistor, 10kΩ pull-up, 3.3V, 1000 Hz PWM LED on an Arduino Uno with HC-SR04 at 9600 baud.');
    expect(t).toEqual(expect.arrayContaining(['220Ω', '10kΩ', '3.3V', '1000 Hz', 'PWM', 'LED', 'Arduino Uno', 'HC-SR04', '9600 baud']));
  });

  it('keeps an arrow chain that touches a pin in one token', () => {
    expect(tokensOf('Wire 5V → resistor → GND now.')).toContain('5V → resistor → GND');
  });

  it('turns a fenced block and consecutive code lines into one token each', () => {
    const fenced = protect('See:\n```\nvoid setup() {\n}\n```\nDone.');
    expect(fenced.tokens).toHaveLength(1);
    expect(fenced.text).toBe('See:\n\u27E60\u27E7\nDone.');
    const lines = protect('Sketch:\n#include <Servo.h>\nvoid setup() {\n  pinMode(13, OUTPUT);\n}\nThat is all.');
    expect(lines.tokens[0]).toContain('#include <Servo.h>');
    expect(lines.tokens[0]).toContain('pinMode(13, OUTPUT);');
    expect(lines.text.startsWith('Sketch:\n\u27E60\u27E7\nThat is all.')).toBe(true);
  });

  it('leaves ordinary words alone', () => {
    const p = protect('The longer leg is positive. Current flows from the anode to the cathode.');
    expect(p.tokens).toEqual([]);
    expect(p.text).toBe('The longer leg is positive. Current flows from the anode to the cathode.');
  });

  it('restore(protect(x)) returns x', () => {
    const src = 'Use digitalWrite(13, HIGH) with a 220Ω resistor from 5V → LED → GND.\n\nvoid loop() {\n  delay(1000);\n}';
    const p = protect(src);
    expect(restore(p.text, p.tokens)).toBe(src);
  });
});

describe('restore', () => {
  it('tolerates spacing inside a placeholder and a moved placeholder', () => {
    const p = protect('Set ledPin to OUTPUT.');
    const out = restoreChecked('\u27E6 1 \u27E7 पर \u27E6 0 \u27E7 सेट करें', p.tokens, p.text);
    expect(out.ok).toBe(true);
    expect(out.text).toBe('OUTPUT पर ledPin सेट करें');
  });

  it('reports a dropped, duplicated or invented placeholder', () => {
    const p = protect('Set ledPin to OUTPUT.');
    expect(restoreChecked('\u27E60\u27E7 only', p.tokens, p.text).ok).toBe(false);
    expect(restoreChecked('\u27E60\u27E7 \u27E60\u27E7 \u27E61\u27E7', p.tokens, p.text).ok).toBe(false);
    expect(restoreChecked('\u27E60\u27E7 \u27E61\u27E7 \u27E69\u27E7', p.tokens, p.text).ok).toBe(false);
  });
});

describe('segment', () => {
  it('keeps a short text as one segment', () => {
    expect(segment('Hello world.')).toEqual([{ text: 'Hello world.', sep: '' }]);
  });

  it('splits long text into segments of at most 900 chars and rejoins exactly', () => {
    const para = 'This is a sentence about LEDs and resistors. '.repeat(15).trim();
    const text = [para, para, para].join('\n\n');
    const segs = segment(text);
    expect(segs.length).toBeGreaterThan(1);
    expect(segs.every((s) => s.text.length <= 900)).toBe(true);
    expect(segs.map((s) => s.text + s.sep).join('')).toBe(text);
  });

  it('never splits inside a placeholder', () => {
    const text = `${'x'.repeat(895)}\u27E612\u27E7${'y'.repeat(20)}`;
    const segs = segment(text);
    expect(segs.every((s) => !/\u27E6\d*$/.test(s.text) && !/^\d*\u27E7/.test(s.text))).toBe(true);
    expect(segs.map((s) => s.text + s.sep).join('')).toBe(text);
  });
});

describe('needsTranslation', () => {
  it('is false for placeholders, digits and punctuation only', () => {
    expect(needsTranslation('\u27E60\u27E7\n\u27E61\u27E7 123 -')).toBe(false);
    expect(needsTranslation('\u27E60\u27E7 is on')).toBe(true);
  });
});
