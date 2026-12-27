// Finds Velxio's canvas and its `.canvas-world` element and follows the view (zoom, pan) and the canvas
// size. The overlay is mounted inside `.canvas-world`, so the transform itself needs no maths: this hook only
// tells the overlay how big one screen pixel is in world units, and where the viewport edges are.
import { useEffect, useState } from 'react';
import { getCanvasViewApi } from '../../../lib/canvasView';
import { parseWorldTransform, type View } from './geometry';

export interface CanvasTransform {
  canvas: HTMLElement | null;
  world: HTMLElement | null;
  view: View;
  /** The canvas viewport size in screen pixels. */
  size: { w: number; h: number };
}

const IDENTITY: View = { zoom: 1, panX: 0, panY: 0 };
const NONE: CanvasTransform = { canvas: null, world: null, view: IDENTITY, size: { w: 0, h: 0 } };

function read(canvas: HTMLElement, world: HTMLElement): CanvasTransform {
  const r = canvas.getBoundingClientRect();
  return {
    canvas,
    world,
    view: parseWorldTransform(world.style.transform) ?? IDENTITY,
    size: { w: r.width, h: r.height },
  };
}

const same = (a: CanvasTransform, b: CanvasTransform): boolean =>
  a.canvas === b.canvas &&
  a.world === b.world &&
  a.view.zoom === b.view.zoom &&
  a.view.panX === b.view.panX &&
  a.view.panY === b.view.panY &&
  Math.round(a.size.w) === Math.round(b.size.w) &&
  Math.round(a.size.h) === Math.round(b.size.h);

/**
 * Tracks the canvas the lesson workspace shows. The canvas mounts after the page (EditorPage is lazy) and can be
 * replaced, so it is looked for until found and re-checked. Updates are coalesced to one per animation frame.
 */
export function useCanvasTransform(enabled = true): CanvasTransform {
  const [state, setState] = useState<CanvasTransform>(NONE);

  useEffect(() => {
    if (!enabled) {
      setState(NONE);
      return;
    }
    let raf = 0;
    let canvas: HTMLElement | null = null;
    let world: HTMLElement | null = null;
    let mo: MutationObserver | null = null;
    let ro: ResizeObserver | null = null;

    const measure = () => {
      raf = 0;
      const next = canvas && world ? read(canvas, world) : NONE;
      setState((prev) => (same(prev, next) ? prev : next));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const attach = () => {
      const c = getCanvasViewApi()?.element() ?? null;
      const w = c?.querySelector<HTMLElement>('.canvas-world') ?? null;
      if (c === canvas && w === world) return;
      mo?.disconnect();
      ro?.disconnect();
      canvas = c;
      world = w;
      if (canvas && world) {
        mo = new MutationObserver(schedule);
        mo.observe(world, { attributes: true, attributeFilter: ['style'] });
        if (typeof ResizeObserver !== 'undefined') {
          ro = new ResizeObserver(schedule);
          ro.observe(canvas);
        }
      }
      schedule();
    };

    attach();
    const poll = setInterval(attach, 400);
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    document.addEventListener('fullscreenchange', schedule);
    return () => {
      clearInterval(poll);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      document.removeEventListener('fullscreenchange', schedule);
      mo?.disconnect();
      ro?.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled]);

  return state;
}
