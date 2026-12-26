import React from 'react';
import { Loader2 } from 'lucide-react';
import { cx } from './util';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  /** Shows a spinner, sets aria-busy and ignores clicks. The button keeps focus. */
  loading?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  block?: boolean;
  children?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading = false, leadingIcon, trailingIcon, block, className, children, onClick, type = 'button', disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx('uc uc-btn', `uc-btn--${variant}`, size === 'lg' && 'uc-btn--lg', block && 'uc-btn--block', className)}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={loading ? (e) => e.preventDefault() : onClick}
      {...rest}
    >
      {loading ? (
        <span className="uc-btn__icon" aria-hidden="true"><Loader2 size={16} className="uc-spin" /></span>
      ) : (
        leadingIcon && <span className="uc-btn__icon" aria-hidden="true">{leadingIcon}</span>
      )}
      {children != null && <span>{children}</span>}
      {trailingIcon && !loading && <span className="uc-btn__icon" aria-hidden="true">{trailingIcon}</span>}
    </button>
  );
});
