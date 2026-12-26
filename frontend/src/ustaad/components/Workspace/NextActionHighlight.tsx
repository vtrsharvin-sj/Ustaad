// Next-action highlight (task 7.5): a cyan ring around the element the learner should use next.
// Decorative: aria-hidden and pointer-events none, so it never blocks input.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { WorkspaceLayout } from '../../core/layout';
import './NextActionHighlight.css';

export type HighlightFocus = WorkspaceLayout['focus'];

/** Value of `data-ustaad-target` for a layout focus. 'run' is the Run button, the rest are areas. */
export function targetNameFor(focus: HighlightFocus): string {
  return focus;
}

/** Default visibility test: not inside a hidden/inert subtree and laid out with a non-empty box. */
export function isElementShown(el: Element): boolean {
  if (el.closest('[hidden], [inert]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/**
 * Picks the element to ring: the first candidate that is shown. Velxio keeps its own toolbar mounted but
 * hidden in beginner mode, so a hidden element with the same target name must be skipped.
 */
export function selectHighlightTarget(
  candidates: readonly Element[],
  isShown: (el: Element) => boolean = isElementShown,
): Element | null {
  return candidates.find(isShown) ?? null;
}

export function findHighlightTarget(focus: HighlightFocus, root: ParentNode = document): Element | null {
  const name = targetNameFor(focus);
  return selectHighlightTarget([...root.querySelectorAll(`[data-ustaad-target="${name}"]`)]);
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Outward padding around small controls (the Run button); areas are ringed on their own edge. */
const PAD: Partial<Record<HighlightFocus, number>> = { run: 3 };

export interface NextActionHighlightProps {
  /** Layout focus of the current step, or null for no highlight. */
  focus: HighlightFocus | null;
}

export function NextActionHighlight({ focus }: NextActionHighlightProps) {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    if (!focus) {
      setBox(null);
      return;
    }
    let raf = 0;
    let ro: ResizeObserver | null = null;
    let observed: Element | null = null;
    const measure = () => {
      raf = 0;
      const target = findHighlightTarget(focus);
      if (target !== observed) {
        ro?.disconnect();
        observed = target;
        if (target && typeof ResizeObserver !== 'undefined') {
          ro ??= new ResizeObserver(schedule);
          ro.observe(target);
        }
      }
      if (!target) return setBox(null);
      const r = target.getBoundingClientRect();
      const pad = PAD[focus] ?? 0;
      const next = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
      setBox((prev) =>
        prev && prev.left === next.left && prev.top === next.top && prev.width === next.width && prev.height === next.height
          ? prev
          : next,
      );
    };
    function schedule() {
      if (!raf) raf = requestAnimationFrame(measure);
    }
    schedule();
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    // Targets mount late (EditorPage, tutor) and move when panels are resized or toggled.
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      mo.disconnect();
      ro?.disconnect();
    };
  }, [focus]);

  if (!focus || !box) return null;
  return createPortal(
    <div
      className={`unah unah--${focus}`}
      aria-hidden="true"
      data-ustaad-highlight={focus}
      style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
    />,
    document.body,
  );
}
