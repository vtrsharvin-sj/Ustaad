import { useId, useRef, useState } from 'react';
import { Button, Dialog } from '../../design/components';
import { MAX_PROJECT_NAME, validateProjectName } from '../../core/projectList';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { ProjectDoc } from '../../services/storage/types';

export interface RenameDialogProps {
  project: ProjectDoc | null;
  /** Names of every other project, for the uniqueness check. */
  otherNames: readonly string[];
  onClose: () => void;
  onSubmit: (project: ProjectDoc, name: string) => Promise<void>;
}

/** Rename form: name must be non-empty, at most 60 characters and not used by another project. */
/** Remounts per project, so the field always starts from that project's current name. */
export function RenameDialog(props: RenameDialogProps) {
  return <RenameForm key={props.project?.id ?? 'closed'} {...props} />;
}

function RenameForm({ project, onClose, onSubmit, otherNames }: RenameDialogProps) {
  const { t } = useUstaadT();
  const [name, setName] = useState(project?.name ?? '');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errId = useId();
  const formId = useId();

  const error = project ? validateProjectName(name, otherNames) : null;
  const unchanged = !!project && name.trim() === project.name;
  // Show an error as soon as the learner has typed something wrong; an untouched name is never an error.
  const showError = error && !unchanged ? t(`projects.nameError.${error}`, { max: MAX_PROJECT_NAME }) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || error || busy) return;
    if (unchanged) return onClose();
    setBusy(true);
    try {
      await onSubmit(project, name.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!project}
      onClose={onClose}
      title={t('projects.renameTitle')}
      initialFocusRef={input}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId} loading={busy} disabled={!!error && !unchanged}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id={formId} className="u-pform" onSubmit={submit} noValidate>
        <label htmlFor={inputId} className="u-pform__label">{t('projects.nameLabel')}</label>
        <input
          ref={input}
          id={inputId}
          className="u-pinput"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          aria-invalid={!!showError}
          aria-describedby={showError ? errId : undefined}
          autoComplete="off"
          spellCheck={false}
        />
        <p id={errId} className="u-pform__error" role="alert">{showError}</p>
      </form>
    </Dialog>
  );
}
