import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type SimulatorElement = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'wokwi-arduino-mega': SimulatorElement;
      'wokwi-arduino-nano': SimulatorElement;
      'wokwi-arduino-uno': SimulatorElement;
      'velxio-attiny85': SimulatorElement;
      'velxio-epaper': SimulatorElement;
      'velxio-esp32': SimulatorElement;
      'wokwi-led': SimulatorElement;
      'velxio-pi-pico-w': SimulatorElement;
      'velxio-pi-pico': SimulatorElement;
      'wokwi-potentiometer': SimulatorElement;
      'wokwi-pushbutton': SimulatorElement;
      'velxio-raspberry-pi-4': SimulatorElement;
      'velxio-raspberry-pi-5': SimulatorElement;
      'wokwi-resistor': SimulatorElement;
    }
  }
}
