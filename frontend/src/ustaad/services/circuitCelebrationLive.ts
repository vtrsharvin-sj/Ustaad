// The shared celebration service, bound to the real lesson session, progress store and Velxio's stores.
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { LED_VISIBLE_BRIGHTNESS } from '../../simulation/parts/ledBranch';
import { createCircuitCelebration } from './circuitCelebration';
import { editorActions } from './editorActions';
import { lessonSession } from './lessonSession';
import { progressStore } from './progressStore';

const LED_ID = /^(wokwi-)?led$/;

/**
 * Whether any LED in the circuit is lit now, read from the simulated part (the same `value` and
 * `brightness` that the canvas draws). Null when there is no LED or its element is not on the page.
 */
export function readLedLit(): boolean | null {
  const leds = useSimulatorStore.getState().components.filter((c) => LED_ID.test(c.metadataId));
  let seen = false;
  for (const c of leds) {
    const el = document.getElementById(c.id) as (HTMLElement & { value?: unknown; brightness?: unknown }) | null;
    if (!el) continue;
    seen = true;
    const b = typeof el.brightness === 'number' ? el.brightness : 0;
    if (b > LED_VISIBLE_BRIGHTNESS || (el.value === true && b === 0 && el.brightness === undefined)) return true;
  }
  return seen ? false : null;
}

/** Screen position for the spark burst: the first LED on the page, else the centre of the canvas area. */
export function burstAnchor(): { x: number; y: number } {
  for (const c of useSimulatorStore.getState().components) {
    if (!LED_ID.test(c.metadataId)) continue;
    const r = document.getElementById(c.id)?.getBoundingClientRect();
    if (r && r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  const canvas = document.querySelector('[data-ustaad-area="canvas"]')?.getBoundingClientRect();
  if (canvas && canvas.width > 0) return { x: canvas.left + canvas.width / 2, y: canvas.top + canvas.height / 2 };
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

export const circuitCelebration = createCircuitCelebration({
  session: lessonSession,
  onAward: (cb) => progressStore.onAward((a) => cb(a.xp)),
  settled: () => progressStore.flush(),
  isRunning: () => useSimulatorStore.getState().running,
  subscribeRunStarted: (cb) =>
    useSimulatorStore.subscribe((s, prev) => {
      if (s.running && !prev.running) cb();
    }),
  readLedLit,
  runSimulation: () => editorActions.run(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
});
circuitCelebration.start();
