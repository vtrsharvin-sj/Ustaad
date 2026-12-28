// Beginner workspace toolbar (task 7.5). Portals into EditorPage's `beginner-toolbar` slot and offers only
// the controls whose actions exist: Run, Stop, Fit to screen and Serial monitor. Undo, Redo and Reset circuit
// arrive with the circuit history (9.10) through `extraActions`.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Maximize, Play, Square, TerminalSquare } from 'lucide-react';
import { Button } from '../../design/components/Button';
import { useUstaadT } from '../../i18n/useUstaadT';
import { editorActions } from '../../services/editorActions';
import { useSimulatorStore } from '../../../store/useSimulatorStore';
import './BeginnerToolbar.css';

export const BEGINNER_SLOT_SELECTOR = '[data-velxio-slot="beginner-toolbar"]';

/** A control added by a later task (9.10: Undo, Redo, Reset circuit). Rendered after the built-in controls. */
export interface BeginnerToolbarAction {
  id: string;
  /** Already localised visible label. */
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Sets aria-pressed for toggle controls. */
  pressed?: boolean;
  /** Value for data-ustaad-target, for next-action highlighting. */
  target?: string;
}

export interface BeginnerToolbarProps {
  extraActions?: readonly BeginnerToolbarAction[];
  /** Leave out Run and Stop because the workspace top bar already has one Run/Stop. */
  hideRunStop?: boolean;
}

/** The element matching `selector`, re-queried when the DOM changes (the slot mounts with EditorPage). */
export function useSlotElement(selector: string): HTMLElement | null {
  const [el, setEl] = useState<HTMLElement | null>(() => document.querySelector<HTMLElement>(selector));
  useEffect(() => {
    const update = () => {
      const next = document.querySelector<HTMLElement>(selector);
      setEl((prev) => (prev === next ? prev : next));
    };
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [selector]);
  return el;
}

export function BeginnerToolbar({ extraActions = [], hideRunStop = false }: BeginnerToolbarProps) {
  const { t } = useUstaadT();
  const slot = useSlotElement(BEGINNER_SLOT_SELECTOR);
  const running = useSimulatorStore((s) => s.boards.some((b) => b.running));
  const serialOpen = useSimulatorStore((s) => s.serialMonitorOpen);
  if (!slot) return null;
  return createPortal(
    <div className="ubt" role="group" aria-label={t('beginnerToolbar.group')} data-ustaad-beginner-toolbar>
      {!hideRunStop && (
      <>
      <Button
        variant="primary"
        className="ubt__btn"
        leadingIcon={<Play size={16} />}
        onClick={() => editorActions.run()}
        disabled={running}
        data-ustaad-target="run"
      >
        {t('beginnerToolbar.run')}
      </Button>
      <Button
        className="ubt__btn"
        leadingIcon={<Square size={16} />}
        onClick={() => editorActions.stop()}
        disabled={!running}
        data-ustaad-target="stop"
      >
        {t('beginnerToolbar.stop')}
      </Button>
      </>
      )}
      <Button
        className="ubt__btn"
        leadingIcon={<Maximize size={16} />}
        onClick={() => editorActions.zoomToFit()}
        title={t('beginnerToolbar.zoomFit')} aria-label={t('beginnerToolbar.zoomFit')} data-ustaad-target="zoom-fit"
      >
        {t('beginnerToolbar.zoomFit')}
      </Button>
      <Button
        className="ubt__btn"
        leadingIcon={<TerminalSquare size={16} />}
        onClick={() => editorActions.toggleSerial()}
        aria-pressed={serialOpen}
        title={t('beginnerToolbar.serial')} aria-label={t('beginnerToolbar.serial')} data-ustaad-target="serial"
      >
        {t('beginnerToolbar.serial')}
      </Button>
      {extraActions.map((a) => (
        <Button
          key={a.id}
          className="ubt__btn"
          leadingIcon={a.icon}
          onClick={a.onClick}
          disabled={a.disabled}
          aria-pressed={a.pressed}
          title={a.label} aria-label={a.label} data-ustaad-target={a.target}
        >
          {a.label}
        </Button>
      ))}
    </div>,
    slot,
  );
}
