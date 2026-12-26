import { createElement, type ComponentType } from 'react';
import type { IllustrationId } from '../../core/types';
import type { IllustrationProps } from './frame';
import { ButtonIllustration } from './Button';
import { BuzzerIllustration } from './Buzzer';
import { Esp32Illustration } from './Esp32';
import { LedIllustration } from './Led';
import { NanoMegaIllustration } from './NanoMega';
import { PotentiometerIllustration } from './Potentiometer';
import { ResistorIllustration } from './Resistor';
import { RgbIllustration } from './Rgb';
import { SensorIllustration } from './Sensor';
import { ServoIllustration } from './Servo';
import { UltrasonicIllustration } from './Ultrasonic';
import { UnoIllustration } from './Uno';

export type { IllustrationProps } from './frame';

export const ILLUSTRATIONS: Record<IllustrationId, ComponentType<IllustrationProps>> = {
  led: LedIllustration,
  resistor: ResistorIllustration,
  button: ButtonIllustration,
  buzzer: BuzzerIllustration,
  potentiometer: PotentiometerIllustration,
  servo: ServoIllustration,
  sensor: SensorIllustration,
  ultrasonic: UltrasonicIllustration,
  rgb: RgbIllustration,
  uno: UnoIllustration,
  'nano-mega': NanoMegaIllustration,
  esp32: Esp32Illustration,
};

export function Illustration({ id, ...rest }: IllustrationProps & { id: IllustrationId }) {
  return createElement(ILLUSTRATIONS[id], rest);
}
