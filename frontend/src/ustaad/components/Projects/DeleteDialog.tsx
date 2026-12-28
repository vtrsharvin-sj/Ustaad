import { useRef, useState } from 'react';
import { Button, Dialog } from '../../design/components';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { ProjectDoc } from '../../services/storage/types';

export interface DeleteDialogProps {
  project: ProjectDoc | null;
  onClose: () => void;
  onConfirm: (project: ProjectDoc) => Promise<void>;
}

/** Confirmation that names the project. Focus starts on Cancel so Enter never deletes by accident. */
export function DeleteDialog({ project, onClose, onConfirm }: DeleteDialogProps) {
  const { t } = useUstaadT();
  const [busy, setBusy] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);

  const confirm = async () => {
    if (!project || busy) return;
    setBusy(true);
    try {
      await onConfirm(project);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!project}
      onClose={onClose}
      title={t('projects.deleteTitle', { name: project?.name ?? '' })}
      description={t('projects.deleteBody')}
      initialFocusRef={cancel}
      footer={
        <>
          <Button ref={cancel} variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="danger" loading={busy} onClick={() => void confirm()}>{t('projects.deleteConfirm')}</Button>
        </>
      }
    />
  );
}
