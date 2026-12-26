// Helpers for the pre-wired lessons (24-30, 34-40, 44-50).
import type { LessonPart as Part, LessonWire as Wire } from '../core/types';

let wireSeq = 0;
export function w(from: string, fromPin: string, to: string, toPin: string, color = 'green'): Wire {
  wireSeq += 1;
  return {
    id: `ux-w${wireSeq}`,
    start: { componentId: from, pinName: fromPin },
    end: { componentId: to, pinName: toPin },
    color,
    waypoints: [],
  };
}
export function part(type: string, id: string, x: number, y: number, properties: Record<string, unknown> = {}): Part {
  return { type, id, x, y, properties };
}

// Board ids follow Velxio's rule: the first board of a kind gets the kind as id.
// loadExample remaps any board reference to the live board, so 'arduino-uno'
// is safe to use for every AVR lesson.
export const B = 'arduino-uno';
export const ESP = 'esp32';

export const NTC_CODE = `// NTC thermistor temperature (10k, B = 3950)
#define NTC_PIN A1
const float VCC = 5.0;
const float SERIES_R = 10000.0;
const float NOM_R = 10000.0;
const float B_COEFF = 3950.0;
const float NOM_TEMP_K = 298.15;

float readTempC() {
  int raw = analogRead(NTC_PIN);
  float v = raw * (VCC / 1023.0);
  float r = SERIES_R * v / (VCC - v);
  float st = log(r / NOM_R) / B_COEFF + 1.0 / NOM_TEMP_K;
  return (1.0 / st) - 273.15;
}
`;
