import React from 'react';
import { cx } from './util';
import { Tooltip } from './Tooltip';

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  /** Required. Becomes the accessible name and the tooltip text. */
  label: string;
  icon: React.ReactNode;
  variant?: 'ghost' | 'secondary' | 'danger';
  size?: 'md' | 'lg';
  /** Turn the tooltip off (for example inside a menu that already shows the label). */
  noTooltip?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = 'ghost', size = 'md', noTooltip, className, type = 'button', ...rest },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      className={cx('uc uc-iconbtn', variant !== 'ghost' && `uc-iconbtn--${variant}`, size === 'lg' && 'uc-iconbtn--lg', className)}
      {...rest}
    >
      <span aria-hidden="true" style={{ display: 'inline-flex' }}>{icon}</span>
    </button>
  );
  if (noTooltip) return button;
  return <Tooltip content={label} describe={false}>{button}</Tooltip>;
});
