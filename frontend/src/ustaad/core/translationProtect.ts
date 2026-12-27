// Translation protection (task 11.8; requirement 9.9). Pure: no React, DOM, fetch or storage.
//
// Before lesson text goes to the translator, everything that must stay exactly as written is
// replaced by a numbered placeholder `⟦n⟧`:
//   - fenced code blocks, inline `code`, and whole lines that are source code (kept in one token)
//   - function calls and identifiers (digitalWrite(13, HIGH), ledPin, INPUT_PULLUP, Serial.begin)
//   - pin names (5V, 3V3, GND, GND.1, A0, D13, GPIO2, "pin 13")
//   - component and protocol names (LED, PWM, HC-SR04, Arduino Uno, ESP32, I2C ...)
//   - values with units (220Ω, 10kΩ, 3.3V, 1000 Hz, 9600) and arrow chains that touch a pin
// After translation `restore` puts them back. A translator may move a placeholder to fit the
// target grammar, so restoring is by index, not by position. A placeholder that is missing,
// duplicated or unknown means the segment cannot be trusted: `restoreChecked` reports it and the
// caller shows the English text for that segment.
export interface ProtectedText {
  /** The text with `⟦n⟧` placeholders. */
  text: string;
  /** tokens[n] is the original text of placeholder n. */
  tokens: string[];
}

export interface RestoreResult {
  text: string;
  /** False when a placeholder was dropped, duplicated or invented by the translator. */
  ok: boolean;
}

export interface Segment {
  /** Protected text of this segment (at most `max` characters). */
  text: string;
  /** Exact separator between this segment and the next ('' for the last). */
  sep: string;
}

export const MAX_SEGMENT_CHARS = 900;
const OPEN = '\u27E6'; // ⟦
const CLOSE = '\u27E7'; // ⟧

// ── Code lines ────────────────────────────────────────────────────────────────

const CODE_LINE = [
  /^\s*#\s*(include|define|ifdef|ifndef|endif|pragma)\b/,
  /^\s*(void|int|long|float|double|bool|boolean|byte|char|unsigned|const|String|struct|class)\b[^!?]*[;{)]\s*$/,
  /^\s*(if|for|while|switch|else)\b.*[{;]\s*$/,
  /^\s*[A-Za-z_][\w.]*\s*\(.*\)\s*;\s*$/,
  /^\s*[A-Za-z_][\w[\].]*\s*(=|\+=|-=|\+\+|--)[^=].*;\s*$/,
  /^\s*[{}]\s*$/,
  /^\s*\/\/.*$/,
];
const isCodeLine = (line: string): boolean => line.trim() !== '' && CODE_LINE.some((re) => re.test(line));

// ── Inline patterns (one master regex, one pass, so patterns never see each other's output) ─────

const ARROW = String.raw`(?:\u2192|\u21D2|->|\u2014>)`; // → ⇒ -> —>
const PIN = String.raw`(?:3V3|5V|VIN|AREF|GND(?:\.\d+)?|A[0-7]|D\d{1,2}|GPIO\d{1,2}|TX\d?|RX\d?)`;
const UNIT = String.raw`(?:\s?(?:[kKM]?\u03A9|[kKM]?ohms?|V|mA|\u00B5A|[kM]?Hz|ms|\u00B5s|%|\u00B0C|\u00B0F|nF|\u00B5F|pF|baud)|A)`; // Ω µ °
const COMPONENT = String.raw`(?:LEDs?|PWM|RGB|NTC|LDR|PIR|LM35|DHT\d{2}|HC-SR\d{2}|SG90|Wi-Fi|UART|I2C|SPI|ESP32|ESP8266|USB|IDE|Velxio|Arduino\s+(?:Uno|Nano|Mega(?:\s*2560)?))`;
const CONSTANT = String.raw`(?:HIGH|LOW|INPUT_PULLUP|INPUT|OUTPUT|LED_BUILTIN|CHANGE|RISING|FALLING)`;

const PARTS = [
  '`[^`\\n]+`', // inline code
  String.raw`\b${PIN}\b(?:\s*${ARROW}\s*[A-Za-z][\w.]*)+`, // arrow chain starting at a pin
  String.raw`(?:\b[A-Za-z][\w.]*\s*${ARROW}\s*)+\b${PIN}\b`, // arrow chain ending at a pin
  String.raw`\b[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\([^()\n]*\)`, // function call
  String.raw`\b(?:Serial\d?|Wire|Servo|SPI)\.[A-Za-z_]\w*`, // library member
  String.raw`\b\d+(?:\.\d+)?${UNIT}(?![A-Za-z])`, // value with unit
  String.raw`\b${PIN}\b`, // pin
  String.raw`\b${COMPONENT}\b`, // component / protocol
  String.raw`\b(?:LED|R|C|U|SW|BZ)\d{1,2}\b`, // part designators R1, LED1
  String.raw`\b[a-z]+(?:[A-Z][a-z0-9]*)+\b`, // camelCase identifier
  String.raw`\b[A-Za-z]+(?:_[A-Za-z0-9]+)+\b`, // snake_case identifier
  String.raw`\b${CONSTANT}\b`, // Arduino constant
  String.raw`\bpins?\s+(\d{1,2})\b`, // "pin 13": only the number is protected (group 1)
  String.raw`\b\d{4,6}\b`, // 9600, 115200
];
const MASTER = new RegExp(PARTS.map((p) => `(?:${p})`).join('|'), 'g');
/** Index of the capture group that holds the protected part of a "pin 13" match. */
const PIN_NUMBER_GROUP = 1;

/** Replaces protected parts in one prose line. */
function protectInline(line: string, tokens: string[]): string {
  return line.replace(MASTER, (...args: unknown[]) => {
    const whole = args[0] as string;
    const num = args[PIN_NUMBER_GROUP] as string | undefined;
    if (typeof num === 'string') {
      const prefix = whole.slice(0, whole.length - num.length);
      tokens.push(num);
      return `${prefix}${OPEN}${tokens.length - 1}${CLOSE}`;
    }
    tokens.push(whole);
    return `${OPEN}${tokens.length - 1}${CLOSE}`;
  });
}

/** Replaces everything that must not be translated with `⟦n⟧` placeholders. */
export function protect(input: string): ProtectedText {
  const tokens: string[] = [];
  const out: string[] = [];
  // Placeholder brackets already in the source would confuse restore; neutralise them.
  const src = input.replace(/[\u27E6\u27E7]/g, (c) => (c === OPEN ? '[' : ']'));
  const lines = src.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    // Fenced block: everything up to the closing fence is one token.
    if (/^\s*```/.test(line)) {
      let j = i + 1;
      while (j < lines.length && !/^\s*```/.test(lines[j])) j++;
      const end = Math.min(j, lines.length - 1);
      tokens.push(lines.slice(i, end + 1).join('\n'));
      out.push(`${OPEN}${tokens.length - 1}${CLOSE}`);
      i = end + 1;
      continue;
    }
    // A run of source-code lines becomes one token.
    if (isCodeLine(line)) {
      let j = i;
      while (
        j + 1 < lines.length &&
        (isCodeLine(lines[j + 1]) || (lines[j + 1].trim() === '' && j + 2 < lines.length && isCodeLine(lines[j + 2])))
      ) j++;
      tokens.push(lines.slice(i, j + 1).join('\n'));
      out.push(`${OPEN}${tokens.length - 1}${CLOSE}`);
      i = j + 1;
      continue;
    }
    out.push(protectInline(line, tokens));
    i++;
  }
  return { text: out.join('\n'), tokens };
}

// ── Restore ───────────────────────────────────────────────────────────────────

const PLACEHOLDER = /\u27E6\s*(\d+)\s*\u27E7/g;

/** Indices of the placeholders in `text`, in order of appearance. */
export function placeholderIds(text: string): number[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => Number(m[1]));
}

/**
 * Puts the original tokens back. Tolerates whitespace inside a placeholder (`⟦ 3 ⟧`).
 * `ok` is false if the translated text lacks a placeholder of `source`, repeats one, or has one
 * that does not exist. When `source` is omitted, every token index in 0..n-1 must appear once.
 */
export function restoreChecked(translated: string, tokens: readonly string[], source?: string): RestoreResult {
  const expected = source !== undefined ? placeholderIds(source) : tokens.map((_, i) => i);
  const got = placeholderIds(translated);
  const seen = new Set<number>();
  let ok = got.length === expected.length;
  for (const id of got) {
    if (seen.has(id) || id >= tokens.length) ok = false;
    seen.add(id);
  }
  for (const id of expected) if (!seen.has(id)) ok = false;
  const text = translated.replace(PLACEHOLDER, (_m, d: string) => tokens[Number(d)] ?? '');
  return { text, ok };
}

/** The restored text only. Use `restoreChecked` to learn whether the translator kept every token. */
export function restore(translated: string, tokens: readonly string[]): string {
  return restoreChecked(translated, tokens).text;
}

// ── Segmentation ──────────────────────────────────────────────────────────────

const SPLITTERS: RegExp[] = [/(\n{2,})/, /(\n)/, /((?<=[.!?\u0964])\s+)/, /( )/];

/** Splits into pieces and the exact separators between them, each piece at most `max` characters. */
function pieces(text: string, max: number, level = 0): { parts: string[]; seps: string[] } {
  if (text.length <= max) return { parts: [text], seps: [] };
  if (level >= SPLITTERS.length) {
    // No separator left: hard split, never inside a placeholder.
    const parts: string[] = [];
    let from = 0;
    while (from < text.length) {
      let to = Math.min(text.length, from + max);
      const open = text.lastIndexOf(OPEN, to - 1);
      if (to < text.length && open > from && text.indexOf(CLOSE, open) >= to) to = open;
      parts.push(text.slice(from, to));
      from = to;
    }
    return { parts, seps: parts.slice(1).map(() => '') };
  }
  const split = text.split(SPLITTERS[level]);
  if (split.length === 1) return pieces(text, max, level + 1);
  const parts: string[] = [];
  const seps: string[] = [];
  for (let i = 0; i < split.length; i += 2) {
    const sub = pieces(split[i], max, level + 1);
    sub.parts.forEach((p, k) => {
      parts.push(p);
      if (k < sub.seps.length) seps.push(sub.seps[k]);
    });
    if (i + 1 < split.length) seps.push(split[i + 1]);
  }
  return { parts, seps };
}

/**
 * Splits protected text into segments of at most `max` characters, packing neighbouring pieces
 * together so a short text is a single segment (one request). Separators are kept exactly.
 */
export function segment(protectedText: string, max = MAX_SEGMENT_CHARS): Segment[] {
  if (protectedText === '') return [];
  const { parts, seps } = pieces(protectedText, max);
  const out: Segment[] = [];
  let cur = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const joined = cur + seps[i - 1] + parts[i];
    if (joined.length <= max) cur = joined;
    else {
      out.push({ text: cur, sep: seps[i - 1] });
      cur = parts[i];
    }
  }
  out.push({ text: cur, sep: '' });
  return out;
}

/** True when a segment has words to translate (not just placeholders, digits and punctuation). */
export function needsTranslation(segmentText: string): boolean {
  return /\p{L}/u.test(segmentText.replace(/\u27E6\s*\d+\s*\u27E7/g, ''));
}
