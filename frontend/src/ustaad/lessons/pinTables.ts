// Static pin tables for the boards and parts that appear in the lesson circuits.
// They mirror the pins that the wokwi elements (and Velxio's ESP32 element) expose;
// `circuits-data.test.ts` cross-checks them against the element sources.
import type { BoardKind } from '../core/types';

const range = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const analog = (n: number): string[] => Array.from({ length: n }, (_, i) => `A${i}`);

export const BOARD_PINS: Record<string, readonly string[]> = {
  'arduino-uno': [...range(0, 13), ...analog(6), '5V', '3.3V', 'VIN', 'GND.1', 'GND.2', 'GND.3', 'AREF', 'IOREF', 'RESET'],
  'arduino-nano': [...range(0, 13), ...analog(8), '5V', '5V.2', '3.3V', 'VIN', 'GND.1', 'GND.2', 'GND.3', 'AREF', 'RESET'],
  'arduino-mega': [
    ...range(0, 53), ...analog(16), '5V', '5V.1', '5V.2', '3.3V', 'VIN',
    'GND.1', 'GND.2', 'GND.3', 'GND.4', 'GND.5', 'AREF', 'IOREF', 'RESET',
  ],
  esp32: ['2', '4', '5', '12', '13', '14', '15', '16', '17', '18', '19', '21', '22', '23', '25', '26', '27', '32', '33', '34', '35', 'GND', 'GND2', 'VIN', '3V3', 'EN', 'VP', 'VN'],
};

/** Every ground pad of a board. They are tied together on the board, so any one is a valid GND. */
export const BOARD_GND: Record<string, readonly string[]> = {
  'arduino-uno': ['GND.1', 'GND.2', 'GND.3'],
  'arduino-nano': ['GND.1', 'GND.2', 'GND.3'],
  'arduino-mega': ['GND.1', 'GND.2', 'GND.3', 'GND.4', 'GND.5'],
  esp32: ['GND', 'GND2'],
};

/** Every 5V output pad of a board (the ESP32 lessons only use 3.3V logic and have none). */
export const BOARD_5V: Record<string, readonly string[]> = {
  'arduino-uno': ['5V'],
  'arduino-nano': ['5V', '5V.2'],
  'arduino-mega': ['5V', '5V.1', '5V.2'],
  esp32: [],
};

export const BOARD_NAME: Record<string, string> = {
  'arduino-uno': 'Arduino Uno',
  'arduino-nano': 'Arduino Nano',
  'arduino-mega': 'Arduino Mega',
  esp32: 'ESP32',
};

export const PART_PINS: Record<string, readonly string[]> = {
  'wokwi-led': ['A', 'C'],
  'wokwi-resistor': ['1', '2'],
  'wokwi-pushbutton': ['1.l', '2.l', '1.r', '2.r'],
  'wokwi-buzzer': ['1', '2'],
  'wokwi-potentiometer': ['GND', 'SIG', 'VCC'],
  'wokwi-rgb-led': ['R', 'COM', 'G', 'B'],
  'wokwi-servo': ['GND', 'V+', 'PWM'],
  'wokwi-ntc-temperature-sensor': ['GND', 'VCC', 'OUT'],
  'wokwi-photoresistor-sensor': ['VCC', 'GND', 'DO', 'AO'],
  'wokwi-hc-sr04': ['VCC', 'TRIG', 'ECHO', 'GND'],
  'wokwi-pir-motion-sensor': ['VCC', 'OUT', 'GND'],
  'wokwi-dht22': ['VCC', 'SDA', 'NC', 'GND'],
};

export const PART_NAME: Record<string, string> = {
  'wokwi-led': 'LED',
  'wokwi-resistor': 'resistor',
  'wokwi-pushbutton': 'button',
  'wokwi-buzzer': 'buzzer',
  'wokwi-potentiometer': 'potentiometer',
  'wokwi-rgb-led': 'RGB LED',
  'wokwi-servo': 'servo',
  'wokwi-ntc-temperature-sensor': 'NTC thermistor',
  'wokwi-photoresistor-sensor': 'light sensor',
  'wokwi-hc-sr04': 'HC-SR04 sensor',
  'wokwi-pir-motion-sensor': 'PIR sensor',
  'wokwi-dht22': 'DHT22 sensor',
};

export function isBoardKind(b: string): b is BoardKind {
  return b in BOARD_PINS;
}
