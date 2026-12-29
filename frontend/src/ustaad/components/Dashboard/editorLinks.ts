import type { BoardKind } from '../../core/types';

/** Board names are product names, so they are not translated. */
export const BOARD_NAMES: Record<BoardKind, string> = {
  'arduino-uno': 'Arduino Uno',
  'arduino-nano': 'Arduino Nano',
  'arduino-mega': 'Arduino Mega',
  'raspberry-pi-pico': 'Raspberry Pi Pico',
  esp32: 'ESP32',
};

/** Loads the editor chunk ahead of the click. Same module App.tsx lazy-loads, so the bundler shares it. */
let editorPreloaded = false;
export function preloadEditor(): void {
  if (editorPreloaded) return;
  editorPreloaded = true;
  void import('../../../pages/EditorPage').catch(() => {
    editorPreloaded = false;
  });
}
