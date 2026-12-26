import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { IconButton } from './IconButton';
import { FOCUSABLE, cx } from './util';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** Visible heading, also the accessible name. */
  title: string;
  description?: string;
  children?: React.ReactNode;
  /** Usually Buttons. Rendered right-aligned in the footer. */
  footer?: React.ReactNode;
  size?: 'md' | 'lg';
  /** Element to focus on open. Defaults to the first focusable element in the dialog. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /** Close when the backdrop is pressed. Default true. */
  dismissOnBackdrop?: boolean;
}

/** Modal dialog: portal to body, focus trap, Escape closes, focus returns to the opener. */
export const Dialog: React.FC<DialogProps> = ({
  open, onClose, title, description, children, footer, size = 'md', initialFocusRef, dismissOnBackdrop = true,
}) => {
  const { t } = useUstaadT();
  const titleId = useId();
  const descId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const el = panel.current;
    const target = initialFocusRef?.current ?? el?.querySelector<HTMLElement>(FOCUSABLE) ?? el;
    target?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) { e.preventDefault(); el.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !el.contains(active) || active === el) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      if (opener && document.contains(opener)) opener.focus();
    };
    // initialFocusRef is read once when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="uc uc-overlay"
      onMouseDown={(e) => { if (dismissOnBackdrop && e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx('uc-dialog', size === 'lg' && 'uc-dialog--lg')}
      >
        <div className="uc-dialog__head">
          <div className="uc-dialog__titles">
            <h2 id={titleId} className="uc-dialog__title">{title}</h2>
            {description && <p id={descId} className="uc-dialog__desc">{description}</p>}
          </div>
          <IconButton label={t('common.close')} icon={<X size={18} />} onClick={onClose} noTooltip />
        </div>
        {children != null && <div className="uc-dialog__body">{children}</div>}
        {footer && <div className="uc-dialog__foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
};
