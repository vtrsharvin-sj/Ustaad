import { AlertCircle, Check, CloudOff, HardDrive, Loader2 } from 'lucide-react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useSaveStatus, type SaveState } from '../../services/saveStatus';

const ICONS: Record<Exclude<SaveState, 'idle'>, React.ReactNode> = {
  saving: <Loader2 size={14} className="uc-spin" aria-hidden="true" />,
  saved: <Check size={14} aria-hidden="true" />,
  offline: <CloudOff size={14} aria-hidden="true" />,
  error: <AlertCircle size={14} aria-hidden="true" />,
  memory: <HardDrive size={14} aria-hidden="true" />,
};

export interface SaveStatusProps {
  /** Override the shared store (tests, previews). */
  state?: SaveState;
}

/** Autosave state. Renders nothing until a real status has been reported. */
export function SaveStatus({ state }: SaveStatusProps) {
  const { t } = useUstaadT();
  const shared = useSaveStatus();
  const s = state ?? shared;
  if (s === 'idle') return null;
  return (
    <span
      className={`u-save u-save--${s}`}
      role="status"
      aria-live="polite"
      aria-label={`${t('workspace.save.label')}: ${t(`workspace.save.${s}`)}`}
      data-state={s}
    >
      {ICONS[s]}
      <span className="u-save__text">{t(`workspace.save.${s}`)}</span>
    </span>
  );
}
