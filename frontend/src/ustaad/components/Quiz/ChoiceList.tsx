// A single-choice list with radiogroup semantics: one tab stop, arrow keys move and select, Space or Enter selects.
// The selected option shows a marker icon and a text label (Selected / Correct / Incorrect), never colour alone.
// Shared by multiple choice, true or false, identify the component and find the mistake.
import { Check, Circle, CircleDot, X } from 'lucide-react';
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useUstaadT } from '../../i18n/useUstaadT';
export interface ChoiceOption { id: string; text: string; lead?: ReactNode }
export interface ChoiceListProps {
  options: ChoiceOption[];
  value: string;
  onChange: (id: string) => void;
  /** Id of the element that names the group (usually the question prompt). */
  labelledBy?: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** Show option text in the code font (code lines, connections). */
  mono?: boolean;
  /** Verdict for the selected option, once graded. */
  verdict?: 'correct' | 'incorrect' | null;
  className?: string;
}
export function ChoiceList({ options, value, onChange, labelledBy, ariaLabel, disabled, mono, verdict, className }: ChoiceListProps) {
  const { t } = useUstaadT();
  const uid = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = options.findIndex((o) => o.id === value);
  const tabIndex = (i: number) => (disabled ? -1 : i === (selectedIndex >= 0 ? selectedIndex : 0) ? 0 : -1);
  const move = (from: number, delta: number) => {
    const n = options.length;
    const to = (from + delta + n) % n;
    onChange(options[to].id);
    refs.current[to]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); move(i, 1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); move(i, -1); }
    else if (e.key === 'Home') { e.preventDefault(); move(0, 0); }
    else if (e.key === 'End') { e.preventDefault(); move(options.length - 1, 0); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onChange(options[i].id); }
  };
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : ariaLabel} aria-disabled={disabled || undefined} className={`ustaad-choices${className ? ` ${className}` : ''}`}>
      {options.map((o, i) => {
        const selected = o.id === value;
        const state = selected ? (verdict === 'correct' ? 'correct' : verdict === 'incorrect' ? 'incorrect' : 'selected') : 'idle';
        const Mark = state === 'correct' ? Check : state === 'incorrect' ? X : selected ? CircleDot : Circle;
        return (
          <button
            key={o.id}
            id={`${uid}-${o.id}`}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={tabIndex(i)}
            disabled={disabled}
            className="ustaad-choice"
            data-state={state}
            data-testid={`choice-${o.id}`}
            onClick={() => onChange(o.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <Mark size={18} aria-hidden="true" className="ustaad-choice__mark" />
            {o.lead && <span className="ustaad-choice__lead" aria-hidden="true">{o.lead}</span>}
            <span className={`ustaad-choice__text${mono ? ' ustaad-mono' : ''}`}>{o.text}</span>
            {selected && (
              <span className="ustaad-choice__state">
                {state === 'correct' ? t('quiz.correct') : state === 'incorrect' ? t('quiz.incorrect') : t('quiz.selected')}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
