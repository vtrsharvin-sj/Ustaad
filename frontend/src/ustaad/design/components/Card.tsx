import React from 'react';
import { cx } from './util';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  /** Element to render. Use 'a' or 'button' for interactive cards so they are keyboard reachable. */
  as?: React.ElementType;
  /** Adds hover lift and a pointer cursor. Pair with `as="a"`/`as="button"` or a role and tabIndex. */
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md';
  raised?: boolean;
  // Anchor and button props pass straight through.
  href?: string;
  to?: string;
  type?: 'button' | 'submit' | 'reset';
}

/** 16px radius, 1px border, shadow-1. */
export const Card = React.forwardRef<HTMLElement, CardProps>(function Card(
  { as: Tag = 'div', interactive, padding = 'md', raised, className, ...rest },
  ref,
) {
  const props: Record<string, unknown> = { ...rest };
  if (Tag === 'button' && props.type === undefined) props.type = 'button';
  return (
    <Tag
      ref={ref}
      className={cx(
        'uc uc-card',
        padding === 'none' && 'uc-card--pad-0',
        padding === 'sm' && 'uc-card--pad-sm',
        raised && 'uc-card--raised',
        interactive && 'uc-card--interactive u-lift',
        className,
      )}
      {...props}
    />
  );
});
