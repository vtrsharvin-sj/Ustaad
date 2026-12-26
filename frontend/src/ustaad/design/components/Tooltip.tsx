import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cx } from './util';

export interface TooltipProps {
  content: React.ReactNode;
  /** Exactly one focusable element. */
  children: React.ReactElement<Record<string, unknown>>;
  placement?: 'top' | 'bottom' | 'right';
  /** Hover delay in ms. Keyboard focus opens it immediately. */
  delay?: number;
  /** Add aria-describedby to the child. Turn off when the child's accessible name already is the tooltip text. */
  describe?: boolean;
}

/** Tooltip shown on hover and keyboard focus. Escape closes it. */
export const Tooltip: React.FC<TooltipProps> = ({ content, children, placement = 'top', delay = 300, describe = true }) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const show = useCallback((immediate: boolean) => {
    clear();
    if (immediate || delay <= 0) setOpen(true);
    else timer.current = setTimeout(() => setOpen(true), delay);
  }, [delay]);
  const hide = useCallback(() => { clear(); setOpen(false); }, []);
  useEffect(() => clear, []);

  const child = describe && open
    ? React.cloneElement(children, { 'aria-describedby': id })
    : children;

  return (
    <span
      className="uc uc-tip-wrap"
      onMouseEnter={() => show(false)}
      onMouseLeave={hide}
      onFocus={() => show(true)}
      onBlur={hide}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { hide(); } }}
    >
      {child}
      {open && (
        <span role="tooltip" id={id} className={cx('uc-tip', `uc-tip--${placement}`)}>
          {content}
        </span>
      )}
    </span>
  );
};
