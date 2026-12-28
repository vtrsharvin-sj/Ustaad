import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { MAX_PROJECT_NAME } from '../../core/projectList';
import type { RenameError } from '../../services/projectWorkspace';
import './ProjectNameField.css';

export interface ProjectNameFieldProps {
  name: string;
  /** Returns an error code when the name is not accepted. */
  onRename(name: string): RenameError | null;
}

/** The project's name in the workspace header. Click (or Enter) to rename; Enter or leaving the field saves, Escape cancels. */
export function ProjectNameField({ name, onRename }: ProjectNameFieldProps) {
  const { t } = useUstaadT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<RenameError | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  useEffect(() => {
    if (editing) input.current?.select();
    else if (wasEditing.current) trigger.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const commit = () => {
    const err = onRename(draft);
    if (err) {
      setError(err);
      input.current?.focus();
      return;
    }
    setError(null);
    setEditing(false);
  };
  const cancel = () => {
    setError(null);
    setEditing(false);
  };

  if (!editing) {
    return (
      <button
        ref={trigger}
        type="button"
        className="u-pname__btn"
        data-testid="project-name"
        aria-label={t('projectWorkspace.rename', { name })}
        title={t('projectWorkspace.renameHint')}
        onClick={() => {
          setDraft(name);
          setEditing(true);
        }}
      >
        <span className="u-pname__text">{name}</span>
        <Pencil size={14} aria-hidden="true" />
      </button>
    );
  }
  return (
    <span className="u-pname">
      <label className="u-pname__label" htmlFor="u-pname-input">
        {t('projectWorkspace.nameLabel')}
      </label>
      <input
        id="u-pname-input"
        ref={input}
        className="u-pname__input"
        data-testid="project-name-input"
        value={draft}
        maxLength={MAX_PROJECT_NAME + 20}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'u-pname-error' : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (!error) commit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancel();
          }
        }}
      />
      {error && (
        <span id="u-pname-error" role="alert" className="u-pname__error">
          {t(`projectWorkspace.nameError.${error}`, { max: MAX_PROJECT_NAME })}
        </span>
      )}
    </span>
  );
}
