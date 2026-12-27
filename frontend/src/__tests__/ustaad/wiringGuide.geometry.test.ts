// Task 9.8: the overlay's pure geometry (coordinate transforms, bezier, label placement).
// Validates: Requirements 13.3, 13.4
import { describe, expect, it } from 'vitest';
import {
  bezierPath,
  canvasToWorld,
  closestPair,
  parseWorldTransform,
  placeChip,
  screenToWorldLength,
  worldToCanvas,
} from '../../ustaad/components/WiringGuide/geometry';
import { describePin, displayPinName, PIN_NAME_KEYS, PURPOSE_KEYS } from '../../ustaad/lessons/pinLabels';
import en from '../../ustaad/i18n/en.json';
import hi from '../../ustaad/i18n/hi.json';
import ta from '../../ustaad/i18n/ta.json';
import { guideVisibility } from '../../ustaad/components/WiringGuide/target';

describe('canvas transform', () => {
  it('parses the transform SimulatorCanvas writes on .canvas-world', () => {
    expect(parseWorldTransform('translate(12.5px, -40px) scale(0.5)')).toEqual({ zoom: 0.5, panX: 12.5, panY: -40 });
    expect(parseWorldTransform('translate(0px, 0px) scale(2)')).toEqual({ zoom: 2, panX: 0, panY: 0 });
  });
  it('rejects anything else', () => {
    expect(parseWorldTransform('')).toBeNull();
    expect(parseWorldTransform(undefined)).toBeNull();
    expect(parseWorldTransform('translate(1px, 2px) scale(0)')).toBeNull();
  });
  it('maps world to canvas and back', () => {
    const view = { zoom: 2, panX: 30, panY: -10 };
    expect(worldToCanvas({ x: 100, y: 50 }, view)).toEqual({ x: 230, y: 90 });
    expect(canvasToWorld({ x: 230, y: 90 }, view)).toEqual({ x: 100, y: 50 });
  });
  it('keeps a screen length constant by dividing by the zoom', () => {
    expect(screenToWorldLength(44, 0.5)).toBe(88);
    expect(screenToWorldLength(44, 2)).toBe(22);
  });
});

describe('closestPair and bezierPath', () => {
  it('picks the nearest pair among equivalent pins', () => {
    const grounds = [{ x: 500, y: 0 }, { x: 40, y: 10 }, { x: 900, y: 0 }];
    expect(closestPair(grounds, [{ x: 50, y: 10 }])).toEqual([1, 0]);
    expect(closestPair([], [{ x: 0, y: 0 }])).toBeNull();
  });
  it('starts and ends on the pins', () => {
    const d = bezierPath({ x: 10, y: 20 }, { x: 110, y: 20 });
    expect(d.startsWith('M 10 20 C')).toBe(true);
    expect(d.endsWith('110 20')).toBe(true);
  });
});

describe('placeChip', () => {
  const chip = { w: 160, h: 32 };
  const vp = { w: 800, h: 500 };
  it('puts the chip above the ring, centred, when there is room', () => {
    const p = placeChip({ x: 400, y: 250 }, chip, vp, 'above', 14);
    expect(p.side).toBe('above');
    expect(p.dx).toBe(-80);
    expect(p.dy).toBeLessThanOrEqual(-(14 + 8 + 32));
  });
  it('never overlaps the pin ring: the chip box stays outside the ring', () => {
    for (const side of ['above', 'below'] as const) {
      const p = placeChip({ x: 400, y: 250 }, chip, vp, side, 14);
      const top = p.dy;
      const bottom = p.dy + chip.h;
      expect(top >= 14 || bottom <= -14).toBe(true);
    }
  });
  it('flips below near the top edge and above near the bottom edge', () => {
    expect(placeChip({ x: 400, y: 20 }, chip, vp, 'above', 14).side).toBe('below');
    expect(placeChip({ x: 400, y: 490 }, chip, vp, 'below', 14).side).toBe('above');
  });
  it('slides sideways to stay inside the viewport', () => {
    const right = placeChip({ x: 790, y: 250 }, chip, vp, 'above', 14);
    expect(790 + right.dx + chip.w).toBeLessThanOrEqual(vp.w);
    const left = placeChip({ x: 5, y: 250 }, chip, vp, 'above', 14);
    expect(5 + left.dx).toBeGreaterThanOrEqual(0);
  });
});

describe('guideVisibility', () => {
  it('shows rings and path in Guided mode only; a level-3 hint rings the pins in any mode', () => {
    expect(guideVisibility('guided', false)).toEqual({ rings: true, path: true });
    expect(guideVisibility('practice', false)).toEqual({ rings: false, path: false });
    expect(guideVisibility('challenge', false)).toEqual({ rings: false, path: false });
    expect(guideVisibility('practice', true)).toEqual({ rings: true, path: false });
    expect(guideVisibility('challenge', true)).toEqual({ rings: true, path: false });
  });
});

describe('pin labels', () => {
  it('describes the common pins', () => {
    expect(describePin('arduino-uno', '5V')).toMatchObject({ nameKey: 'pin.board', nameVars: { board: 'Arduino Uno', pin: '5V' }, purposeKey: 'purpose.power5' });
    expect(describePin('arduino-uno', 'GND.2').purposeKey).toBe('purpose.ground');
    expect(describePin('arduino-uno', '13')).toMatchObject({ nameKey: 'pin.boardDigital', purposeKey: 'purpose.digital' });
    expect(describePin('arduino-uno', '9').purposeKey).toBe('purpose.pwm');
    expect(describePin('arduino-uno', 'A0').purposeKey).toBe('purpose.analog');
    expect(describePin('wokwi-resistor', '1')).toMatchObject({ nameKey: 'pin.resistorTerminal', nameVars: { n: '1' } });
    expect(describePin('wokwi-led', 'A').nameKey).toBe('pin.ledAnode');
    expect(describePin('wokwi-led', 'C').purposeKey).toBe('purpose.cathode');
    expect(describePin('wokwi-buzzer', '2').nameKey).toBe('pin.buzzerMinus');
    expect(describePin('wokwi-pushbutton', '1.l')).toMatchObject({ nameKey: 'pin.buttonLeg', nameVars: { n: '1' } });
    expect(describePin('wokwi-servo', 'V+').purposeKey).toBe('purpose.sensorPower');
    expect(describePin('wokwi-servo', 'PWM').purposeKey).toBe('purpose.servoSignal');
    expect(describePin('wokwi-ntc-temperature-sensor', 'OUT').purposeKey).toBe('purpose.sensorSignal');
    expect(describePin('wokwi-potentiometer', 'GND').purposeKey).toBe('purpose.ground');
  });
  it('shows numbered ground pads as GND', () => {
    expect(displayPinName('GND.1')).toBe('GND');
    expect(displayPinName('A0')).toBe('A0');
  });
  it('has every name and purpose key in English, Hindi and Tamil, non-empty', () => {
    for (const [lng, res] of Object.entries({ en, hi, ta }) as Array<[string, Record<string, any>]>) {
      const g = res.wiringGuide;
      for (const k of [...PIN_NAME_KEYS, ...PURPOSE_KEYS]) {
        const v = k.split('.').reduce((o: any, part) => o?.[part], g);
        expect(typeof v === 'string' && v.length > 0, `${lng}: wiringGuide.${k}`).toBe(true);
      }
      for (const k of ['led', 'resistor', 'button', 'buzzer', 'pot', 'rgb', 'servo', 'ntc', 'ldr', 'hcsr04', 'pir', 'dht']) {
        expect(g.part[k], `${lng}: part.${k}`).toBeTruthy();
        expect(g.partInfo[k], `${lng}: partInfo.${k}`).toBeTruthy();
      }
    }
  });
});
