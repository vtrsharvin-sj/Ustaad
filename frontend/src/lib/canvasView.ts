/**
 * Moves what the canvas shows, for whoever changes its size from outside: a
 * panel that takes a strip of it keeps the circuit in the middle with this.
 * The canvas registers the move while it is mounted, as it does the commands
 * of the View menu (editorCommands.ts), which take no numbers.
 */
type Pan = (dx: number, dy: number) => void;

let pan: Pan | null = null;

export function registerCanvasPan(fn: Pan): () => void {
  pan = fn;
  return () => {
    // A remount registers the new one before the old one's cleanup runs.
    if (pan === fn) pan = null;
  };
}

/** By this many pixels of the screen. Nothing happens while there is no canvas. */
export function panCanvas(dx: number, dy: number): void {
  if (dx || dy) pan?.(dx, dy);
}

/**
 * Reads and sets the canvas view (zoom, pan), for a caller that frames the
 * circuit (the Ustaad workspace). Registered by the canvas while mounted.
 * `manual` listeners hear of the learner's own wheel, pinch, drag and zoom
 * buttons, never of a view set through `setCanvasView`.
 */
export interface CanvasViewState {
  zoom: number;
  panX: number;
  panY: number;
}
export interface CanvasViewApi {
  get: () => CanvasViewState;
  set: (view: CanvasViewState) => void;
  /** The canvas element: its rect is the viewport the view is measured against. */
  element: () => HTMLElement | null;
}
let viewApi: CanvasViewApi | null = null;
export function registerCanvasView(api: CanvasViewApi): () => void {
  viewApi = api;
  return () => {
    if (viewApi === api) viewApi = null;
  };
}
export function getCanvasViewApi(): CanvasViewApi | null {
  return viewApi;
}
const manualListeners = new Set<() => void>();
export function onManualCanvasView(fn: () => void): () => void {
  manualListeners.add(fn);
  return () => manualListeners.delete(fn);
}
/** Called by the canvas when the learner changes the view themselves. */
export function notifyManualCanvasView(): void {
  manualListeners.forEach((fn) => fn());
}
