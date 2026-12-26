import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { Logo } from '../../design/brand/Logo';
import { IconButton } from '../../design/components/IconButton';
import { FOCUSABLE } from '../../design/components/util';
import { useUstaadT } from '../../i18n/useUstaadT';
import { NavLinks } from './SideNav';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Navigation drawer for viewports under 768px. Modal: focus moves in, Tab is trapped,
 * Escape and the scrim close it, and focus returns to the menu button.
 */
export function Drawer({ open, onClose }: DrawerProps) {
  const { t } = useUstaadT();
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const el = panel.current;
    // Start on the first navigation link rather than the close button.
    (el?.querySelector<HTMLElement>('nav a[href]') ?? el?.querySelector<HTMLElement>(FOCUSABLE) ?? el)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        el.focus();
        return;
      }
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
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="u-root u-drawer-wrap">
      <div className="u-drawer__scrim" onMouseDown={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t('app.name')}
        tabIndex={-1}
        className="u-drawer"
      >
        <div className="u-drawer__head">
          <Link to="/" aria-label={t('app.name')} className="u-side__logo" onClick={onClose}>
            <Logo variant="full" size={28} />
          </Link>
          <IconButton label={t('nav.closeMenu')} icon={<X size={18} />} onClick={onClose} noTooltip />
        </div>
        <NavLinks onNavigate={onClose} />
      </div>
    </div>,
    document.body,
  );
}
