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

import { BreadboardCircuitIllustration, ButtonPullupIllustration, LedArrayIllustration, TrafficLightIllustration } from './circuits';
import { CodeSerialIllustration, DebugIllustration, ForLoopIllustration, FunctionsIllustration, LoopTimingIllustration, StateMachineIllustration, VariablesIllustration } from './code';
import { AnalogDialIllustration, PwmWaveIllustration, ServoArmIllustration, SmartHomeIllustration, SonarIllustration, SoundWaveIllustration, TempLightSensorIllustration } from './signals';
export type { IllustrationProps } from './frame';
export { SuccessIllustration } from './success';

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
  'breadboard-circuit': BreadboardCircuitIllustration,
  'code-serial': CodeSerialIllustration,
  'loop-timing': LoopTimingIllustration,
  'button-pullup': ButtonPullupIllustration,
  'sound-wave': SoundWaveIllustration,
  'analog-dial': AnalogDialIllustration,
  'pwm-wave': PwmWaveIllustration,
  'servo-arm': ServoArmIllustration,
  'temp-light-sensor': TempLightSensorIllustration,
  sonar: SonarIllustration,
  debug: DebugIllustration,
  'smart-home': SmartHomeIllustration,
  variables: VariablesIllustration,
  functions: FunctionsIllustration,
  'for-loop': ForLoopIllustration,
  'led-array': LedArrayIllustration,
  'state-machine': StateMachineIllustration,
  'traffic-light': TrafficLightIllustration,
};

export function Illustration({ id, ...rest }: IllustrationProps & { id: IllustrationId }) {
  return createElement(ILLUSTRATIONS[id], rest);
}
