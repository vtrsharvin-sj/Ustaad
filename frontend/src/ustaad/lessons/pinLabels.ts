// What a pin is and what it is for, as i18n keys (task 9.8). Pin names, part ids and code stay literal in every
// language ("5V", "GND", "A0", "pin 13"); only the plain-language purpose is translated.
//
//   describePin('arduino-uno', '5V')       -> name "Arduino Uno 5V"           purpose "power output, 5 volts"
//   describePin('wokwi-resistor', '1')     -> name "Resistor terminal 1"      purpose "either side works"
//   describePin('wokwi-led', 'A')          -> name "LED anode (A)"            purpose "longer leg: current enters here"
//
// `nameKey`/`purposeKey` are keys under `wiringGuide.` in the Ustaad i18n resources.
import { BOARD_NAME } from './pinTables';

export interface PinDescription {
  nameKey: string;
  nameVars: Record<string, string>;
  purposeKey: string;
}

const BOARDS = new Set(Object.keys(BOARD_NAME));

/** Pins that can do PWM (the ~ marks on the board). */
const PWM: Record<string, ReadonlySet<string>> = {
  'arduino-uno': new Set(['3', '5', '6', '9', '10', '11']),
  'arduino-nano': new Set(['3', '5', '6', '9', '10', '11']),
  'arduino-mega': new Set([...Array.from({ length: 12 }, (_, i) => String(i + 2)), '44', '45', '46']),
  esp32: new Set(),
};

/** `GND.1` is shown as `GND`: the numbered pads are one ground. */
export function displayPinName(pin: string): string {
  return pin.replace(/\.(\d+)$/, '').replace(/^(GND)2$/, '$1');
}

const PART_KEY: Record<string, string> = {
  led: 'led',
  resistor: 'resistor',
  pushbutton: 'button',
  buzzer: 'buzzer',
  potentiometer: 'pot',
  'rgb-led': 'rgb',
  servo: 'servo',
  'ntc-temperature-sensor': 'ntc',
  'photoresistor-sensor': 'ldr',
  'hc-sr04': 'hcsr04',
  'pir-motion-sensor': 'pir',
  dht22: 'dht',
};

/** Velxio's metadata ids drop the wokwi- prefix of the element name; both spellings are accepted. */
const short = (kind: string): string => kind.replace(/^wokwi-/, '');

export const partKeyFor = (kind: string): string | null => PART_KEY[short(kind)] ?? null;

function boardPin(kind: string, pin: string): PinDescription {
  const board = BOARD_NAME[kind] ?? kind;
  const shown = displayPinName(pin);
  const nameVars = { board, pin: shown };
  const nameKey = 'pin.board';
  if (/^(GND|AGND)/i.test(pin)) return { nameKey, nameVars, purposeKey: 'purpose.ground' };
  if (pin === '5V' || /^5V\./.test(pin)) return { nameKey, nameVars, purposeKey: 'purpose.power5' };
  if (/^(3\.3V|3V3)/.test(pin)) return { nameKey, nameVars, purposeKey: 'purpose.power33' };
  if (pin === 'VIN') return { nameKey, nameVars, purposeKey: 'purpose.vin' };
  if (/^A\d+$/.test(pin)) return { nameKey, nameVars, purposeKey: 'purpose.analog' };
  if (/^\d+$/.test(pin)) {
    return { nameKey: 'pin.boardDigital', nameVars, purposeKey: PWM[kind]?.has(pin) ? 'purpose.pwm' : 'purpose.digital' };
  }
  return { nameKey, nameVars, purposeKey: 'purpose.generic' };
}

function partPin(rawKind: string, pin: string): PinDescription {
  const kind = short(rawKind);
  const part = PART_KEY[kind] ?? 'part';
  const generic = (purposeKey: string, shown = pin): PinDescription => ({
    nameKey: `pin.${part}Pin`,
    nameVars: { pin: shown },
    purposeKey,
  });
  switch (kind) {
    case 'led':
      return pin === 'A'
        ? { nameKey: 'pin.ledAnode', nameVars: {}, purposeKey: 'purpose.anode' }
        : { nameKey: 'pin.ledCathode', nameVars: {}, purposeKey: 'purpose.cathode' };
    case 'resistor':
      return { nameKey: 'pin.resistorTerminal', nameVars: { n: pin }, purposeKey: 'purpose.resistor' };
    case 'pushbutton': {
      const leg = pin.replace(/\.[lr]$/, '');
      return { nameKey: 'pin.buttonLeg', nameVars: { n: leg }, purposeKey: 'purpose.buttonLeg' };
    }
    case 'buzzer':
      return pin === '1'
        ? { nameKey: 'pin.buzzerPlus', nameVars: {}, purposeKey: 'purpose.buzzerPlus' }
        : { nameKey: 'pin.buzzerMinus', nameVars: {}, purposeKey: 'purpose.buzzerMinus' };
    case 'servo':
      if (pin === 'PWM') return generic('purpose.servoSignal');
      return generic(pin === 'GND' ? 'purpose.ground' : 'purpose.sensorPower');
    case 'rgb-led':
      return generic(pin === 'COM' ? 'purpose.rgbCommon' : 'purpose.rgbColor');
    case 'hc-sr04':
      return generic(pin === 'VCC' ? 'purpose.sensorPower' : pin === 'GND' ? 'purpose.ground' : 'purpose.sensorSignal');
    default:
      break;
  }
  // Pots and sensors: VCC / GND / SIG / OUT / AO / DO / SDA ...
  if (/^(VCC|V\+|VIN)$/i.test(pin)) return generic('purpose.sensorPower');
  if (/^GND$/i.test(pin)) return generic('purpose.ground');
  return generic('purpose.sensorSignal');
}

/** Describes a pin of a board (`kind` is the board kind, e.g. `arduino-uno`) or of a part (`wokwi-led`, ...). */
export function describePin(kind: string, pin: string): PinDescription {
  return BOARDS.has(kind) ? boardPin(kind, pin) : partPin(kind, pin);
}

/** Every key `describePin` can return, so tests can check each exists in every language. */
export const PIN_NAME_KEYS = [
  'pin.board',
  'pin.boardDigital',
  'pin.ledAnode',
  'pin.ledCathode',
  'pin.resistorTerminal',
  'pin.buttonLeg',
  'pin.buzzerPlus',
  'pin.buzzerMinus',
  'pin.servoPin',
  'pin.rgbPin',
  'pin.potPin',
  'pin.ntcPin',
  'pin.ldrPin',
  'pin.hcsr04Pin',
  'pin.pirPin',
  'pin.dhtPin',
  'pin.partPin',
] as const;

export const PURPOSE_KEYS = [
  'purpose.ground',
  'purpose.power5',
  'purpose.power33',
  'purpose.vin',
  'purpose.analog',
  'purpose.digital',
  'purpose.pwm',
  'purpose.generic',
  'purpose.anode',
  'purpose.cathode',
  'purpose.resistor',
  'purpose.buttonLeg',
  'purpose.buzzerPlus',
  'purpose.buzzerMinus',
  'purpose.servoSignal',
  'purpose.sensorPower',
  'purpose.sensorSignal',
  'purpose.rgbCommon',
  'purpose.rgbColor',
] as const;
