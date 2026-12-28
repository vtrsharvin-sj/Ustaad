import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';

export interface MenuItem {
  id: string;
  label: string;
  /** Leading icon, decorative. */
  icon?: React.ReactNode;
  /** `radio` items show a check and expose aria-checked. */
  checked?: boolean;
  onSelect: () => void;
}

export interface PopoverMenuProps {
  /** Accessible name of the trigger button. */
  label: string;
  /** Visible trigger content. */
  trigger: React.ReactNode;
  triggerClassName?: string;
  items: MenuItem[];
  /** 'radio' makes the items a single-choice group. */
  kind?: 'menu' | 'radio';
  /** Static content shown above the items (not focusable). */
  header?: React.ReactNode;
  align?: 'start' | 'end';
  /**
   * The trigger's accessible name comes from its own content (which must then include the purpose, for
   * example as visually hidden text). Use it when the trigger shows text, so the spoken name starts with
   * what is on screen (WCAG 2.5.3). `label` still names the menu.
   */
  nameFromContent?: boolean;
}

/**
 * Small accessible menu button: aria-haspopup menu, arrow-key roving focus, Escape closes and
 * returns focus to the trigger, outside click closes.
 */
export function PopoverMenu({
  label, trigger, triggerClassName, items, kind = 'menu', header, align = 'end', nameFromContent = false,
}: PopoverMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btn.current?.focus();
  }, []);

  // Focus the checked item (or the first) on open.
  useEffect(() => {
    if (!open) return;
    const checked = items.findIndex((i) => i.checked);
    itemRefs.current[checked >= 0 ? checked : 0]?.focus();
    // items identity changes every render; only react to open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const n = items.length;
    const cur = itemRefs.current.findIndex((r) => r === document.activeElement);
    let next: number | null = null;
    if (e.key === 'ArrowDown') next = (cur + 1) % n;
    else if (e.key === 'ArrowUp') next = (cur - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    } else if (e.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (next !== null) {
      e.preventDefault();
      itemRefs.current[next]?.focus();
    }
  };

  const itemRole = kind === 'radio' ? 'menuitemradio' : 'menuitem';

  return (
    <div className="u-pop" ref={wrap}>
      <button
        ref={btn}
        type="button"
        className={triggerClassName}
        aria-label={nameFromContent ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className={`u-pop__menu u-pop__menu--${align}`}
          onKeyDown={onMenuKey}
        >
          {header && <div className="u-pop__header">{header}</div>}
          {items.map((it, i) => (
            <button
              key={it.id}
              ref={(el) => { itemRefs.current[i] = el; }}
              type="button"
              role={itemRole}
              aria-checked={kind === 'radio' ? !!it.checked : undefined}
              tabIndex={-1}
              className="u-pop__item"
              onClick={() => {
                close(true);
                it.onSelect();
              }}
            >
              {it.icon && <span className="u-pop__icon" aria-hidden="true">{it.icon}</span>}
              <span className="u-pop__label">{it.label}</span>
              {kind === 'radio' && it.checked && <Check size={16} className="u-pop__check" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
