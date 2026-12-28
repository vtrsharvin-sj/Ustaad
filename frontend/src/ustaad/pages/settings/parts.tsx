import { useId, type ReactNode } from 'react';
import { Card } from '../../design/components/Card';

/** One titled card of related settings. The id doubles as the jump-link target. */
export function Section({ id, icon, title, children }: { id: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card as="section" id={id} aria-labelledby={`${id}-h`} className="u-set__card">
      <h2 id={`${id}-h`} className="u-set__h">
        <span className="u-set__h-icon" aria-hidden="true">{icon}</span>
        {title}
      </h2>
      <div className="u-set__body">{children}</div>
    </Card>
  );
}

/** A labelled control with optional help text. `labelId` lets a group refer to the visible label. */
export function Field({
  label,
  hint,
  labelId,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  labelId?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  const hintId = useId();
  return (
    <div className="u-set__field">
      {htmlFor ? (
        <label className="u-set__label" id={labelId} htmlFor={htmlFor}>{label}</label>
      ) : (
        <div className="u-set__label" id={labelId}>{label}</div>
      )}
      {hint && <p className="u-set__hint" id={hintId}>{hint}</p>}
      {children}
    </div>
  );
}

/** A switch backed by a real checkbox, so keyboard and screen readers get native behaviour. */
export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="u-set__toggle">
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="u-set__switch"
        checked={checked}
        aria-describedby={hint ? hintId : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      <label htmlFor={id} className="u-set__toggle-text">
        <span className="u-set__label">{label}</span>
        {hint && <span className="u-set__hint" id={hintId}>{hint}</span>}
      </label>
    </div>
  );
}

export interface RadioItem<T extends string> {
  value: T;
  label: string;
  desc?: string;
}

/** A single-choice list where every option has a description. */
export function RadioList<T extends string>({
  legend,
  name,
  value,
  items,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  items: RadioItem<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="u-set__radios">
      <legend className="u-set__label">{legend}</legend>
      {items.map((it) => (
        <label key={it.value} className={`u-set__radio${it.value === value ? ' is-on' : ''}`}>
          <input type="radio" name={name} value={it.value} checked={it.value === value} onChange={() => onChange(it.value)} />
          <span className="u-set__radio-text">
            <span className="u-set__radio-label">{it.label}</span>
            {it.desc && <span className="u-set__hint">{it.desc}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
