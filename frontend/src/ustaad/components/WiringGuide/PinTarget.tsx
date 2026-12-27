// One highlighted pin: a pulsing ring, a label chip and a focusable button (task 9.8).
//
// The anchor sits at the pin in world space and is scaled by 1/zoom, so everything inside it is measured in
// screen pixels: the ring and the label stay one size at any zoom. The chip is placed above or below the ring,
// never over it, and slides sideways (or flips) to stay inside the canvas.
//
// The button is the keyboard and touch way to pick the pin. On a fine pointer it takes no mouse events (it would
// cover the neighbouring 9px pins of a board); on a touch screen it is a 44px target.
import { useState } from 'react';
import { CHIP_GAP, placeChip, worldToCanvas, type ChipSide, type View } from './geometry';
import type { ResolvedPin } from './pinPositions';

export const RING_RADIUS = 14;
export const TOUCH_TARGET = 44;

/** A text width estimate in px: Latin ~7px per character, wider scripts a little more. */
export function estimateChip(text: string): { w: number; h: number } {
  const perChar = /[\u0900-\u0DFF]/.test(text) ? 9 : 7;
  const w = Math.max(120, Math.min(240, Math.round(text.length * perChar) + 22));
  const lines = Math.max(1, Math.ceil((text.length * perChar) / (w - 22)));
  return { w, h: lines * 18 + 14 };
}

export interface PinTargetProps {
  pin: ResolvedPin;
  /** 'from' or 'to' end of the next connection. */
  role: 'from' | 'to';
  view: View;
  canvasSize: { w: number; h: number };
  name: string;
  purpose: string;
  label: string;
  /** Accessible name and action of the button. */
  actionLabel: string;
  focusHint: string;
  prefer: ChipSide;
  /** The wire in the hand started at this pin. */
  holding: boolean;
  coarse: boolean;
  disabled: boolean;
  onActivate: (pin: ResolvedPin) => void;
}

export function PinTarget(props: PinTargetProps) {
  const { pin, role, view, canvasSize, name, purpose, label, actionLabel, focusHint, prefer, holding, coarse, disabled } = props;
  const [focused, setFocused] = useState(false);
  const key = `${pin.ref.componentId}:${pin.pinName}`;
  const size = coarse ? TOUCH_TARGET : RING_RADIUS * 2;
  const chipSize = estimateChip(focused ? `${label} ${focusHint}` : label);
  const at = worldToCanvas(pin, view);
  const place = placeChip(at, chipSize, canvasSize, prefer, RING_RADIUS);
  return (
    <div
      className={`u-wg-anchor u-wg-anchor--${role}${holding ? ' is-holding' : ''}`}
      style={{ left: pin.x, top: pin.y, transform: `scale(${1 / view.zoom})` }}
      data-wg-anchor={key}
    >
      <span className="u-wg-ring" data-wg-ring={key} aria-hidden="true" style={{ width: RING_RADIUS * 2, height: RING_RADIUS * 2, marginLeft: -RING_RADIUS, marginTop: -RING_RADIUS }}>
        <span className="u-wg-ring__pulse" />
      </span>
      <span
        className={`u-wg-chip u-wg-chip--${place.side}${focused ? ' is-focused' : ''}`}
        data-wg-chip={key}
        style={{ left: place.dx, width: chipSize.w, ...(place.side === 'above' ? { bottom: RING_RADIUS + CHIP_GAP } : { top: RING_RADIUS + CHIP_GAP }) }}
        aria-hidden="true"
      >
        <span className="u-wg-chip__name">{name}</span>
        <span className="u-wg-chip__purpose"> {'\u2014'} {purpose}</span>
        {focused && <span className="u-wg-chip__hint">{focusHint}</span>}
      </span>
      <button
        type="button"
        className={`u-wg-btn${coarse ? ' is-touch' : ''}`}
        data-wg-btn={key}
        aria-label={actionLabel}
        aria-disabled={disabled || undefined}
        style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={() => {
          if (!disabled) props.onActivate(pin);
        }}
        // The canvas handles touches itself and cancels the click that follows them, as it does for its own pins
        // (PinOverlay): a tap is taken from touchend, which also keeps it from being read as a canvas tap.
        onTouchEnd={(e) => {
          e.stopPropagation();
          e.preventDefault();
          if (!disabled) props.onActivate(pin);
        }}
      />
    </div>
  );
}
