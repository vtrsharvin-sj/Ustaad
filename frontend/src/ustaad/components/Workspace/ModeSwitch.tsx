import { GraduationCap, Wrench } from 'lucide-react';
import { SegmentedControl } from '../../design/components/SegmentedControl';
import { Tooltip } from '../../design/components/Tooltip';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useWorkspaceMode, type UstaadWorkspaceMode, type WorkspaceContext } from '../../hooks/useWorkspaceMode';
import './ModeSwitch.css';

export interface ModeSwitchProps {
  /** Controlled value. When omitted the component reads and writes the mode through useWorkspaceMode(context). */
  value?: UstaadWorkspaceMode;
  onChange?: (mode: UstaadWorkspaceMode) => void;
  /** Which preference to use when self-contained. Defaults to 'lesson'. */
  context?: WorkspaceContext;
}

/** Self-contained when rendered as `<ModeSwitch />`; pass `{ value, onChange }` to control it. */
export function ModeSwitch(props: ModeSwitchProps) {
  const [hookMode, setHookMode] = useWorkspaceMode(props.context ?? 'lesson');
  const value = props.value ?? hookMode;
  const onChange = props.onChange ?? setHookMode;
  const { t } = useUstaadT();
  const hint = t(value === 'beginner' ? 'modeSwitch.beginnerHint' : 'modeSwitch.advancedHint');
  return (
    <span className="u-mode">
      <Tooltip content={hint} placement="bottom" describe={false}>
        <span className="u-mode__wrap">
          <SegmentedControl<UstaadWorkspaceMode>
            label={t('modeSwitch.label')}
            value={value}
            onChange={onChange}
            options={[
              { value: 'beginner', label: t('modeSwitch.beginner'), icon: <GraduationCap size={14} /> },
              { value: 'advanced', label: t('modeSwitch.advanced'), icon: <Wrench size={14} /> },
            ]}
          />
        </span>
      </Tooltip>
      <span className="u-mode__sr" role="status" aria-live="polite">{hint}</span>
    </span>
  );
}

