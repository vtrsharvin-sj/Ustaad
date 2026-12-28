import { useRef, useSyncExternalStore } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '../../design/components';
import { useUstaadT } from '../../i18n/useUstaadT';
import { getProjectImporter, projectActionsVersion, subscribeProjectActions } from '../../services/projectActions';

/** Import button. Renders nothing until an importer is registered (task 15.5), so it is never a dead control. */
export function ImportButton({ onFile }: { onFile: (file: File) => void }) {
  const { t } = useUstaadT();
  const input = useRef<HTMLInputElement>(null);
  useSyncExternalStore(subscribeProjectActions, projectActionsVersion);
  const importer = getProjectImporter();
  if (!importer) return null;
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={importer.accept}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
      <Button variant="secondary" leadingIcon={<Upload size={16} />} onClick={() => input.current?.click()}>
        {t('projects.import')}
      </Button>
    </>
  );
}
