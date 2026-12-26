// A keyboard- and pointer-resizable separator (WAI-ARIA "window splitter").
// It controls one numeric value (the size of the panel on one side) and renders only the divider;
// the parent lays out the panels. Used by WorkspaceLayout for the tutor panel width.
import { useCallback, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import './Panels.css';

export const SPLIT_KEY_STEP = 16;

export interface SplitPaneProps {
  /** Current size in px of the controlled panel. */
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  /** Double-click / Enter restores this size. */
  onReset?: () => void;
  /** Accessible name, e.g. "Resize tutor panel". */
  label: string;
  /**
   * True when the controlled panel sits to the right of the divider: moving the divider left
   * (ArrowLeft, dragging left) makes the panel larger.
   */
  panelOnRight?: boolean;
  /** Called when a drag or key press starts, so the parent can mark a manual override. */
  onInteract?: () => void;
  /** Called when a drag ends (e.g. to tell Velxio's canvas the space changed). */
  onCommit?: () => void;
  controls?: string;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function SplitPane({
  value,
  min,
  max,
  onChange,
  onReset,
  label,
  panelOnRight = true,
  onInteract,
  onCommit,
  controls,
}: SplitPaneProps) {
  const [dragging, setDragging] = useState(false);
  const start = useRef({ x: 0, value: 0 });

  const set = useCallback((n: number) => onChange(clamp(Math.round(n), min, max)), [onChange, min, max]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // ArrowRight moves the divider right. With the panel on the right that shrinks it.
    const dir = panelOnRight ? -1 : 1;
    let next: number | null = null;
    switch (e.key) {
      case 'ArrowLeft':
        next = value - dir * SPLIT_KEY_STEP;
        break;
      case 'ArrowRight':
        next = value + dir * SPLIT_KEY_STEP;
        break;
      case 'Home':
        next = min;
        break;
      case 'End':
        next = max;
        break;
      case 'Enter':
        if (onReset) {
          e.preventDefault();
          onInteract?.();
          onReset();
          onCommit?.();
        }
        return;
      default:
        return;
    }
    e.preventDefault();
    onInteract?.();
    set(next);
    onCommit?.();
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    start.current = { x: e.clientX, value };
    setDragging(true);
    onInteract?.();
    document.body.classList.add('ustaad-resizing');
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - start.current.x;
    set(start.current.value + (panelOnRight ? -dx : dx));
  };
  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setDragging(false);
    document.body.classList.remove('ustaad-resizing');
    onCommit?.();
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-controls={controls}
      tabIndex={0}
      className="uws-split"
      data-dragging={dragging ? 'true' : undefined}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => {
        onInteract?.();
        onReset?.();
        onCommit?.();
      }}
    />
  );
}
