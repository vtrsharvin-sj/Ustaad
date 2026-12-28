import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Database, Download, HardDrive, ShieldCheck, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { Button } from '../../design/components/Button';
import { Dialog } from '../../design/components/Dialog';
import { useProgressSnapshot } from '../../hooks/useProgress';
import { useUstaadT } from '../../i18n/useUstaadT';
import {
  backupFileName,
  buildBackup,
  MAX_BACKUP_FILE_BYTES,
  parseBackupFile,
  summarizeBackup,
  type BackupFile,
} from '../../services/backupFile';
import {
  applyBackupRestore,
  applyProgressImport,
  downloadTextFile,
  eraseAllData,
  ERASE_WORD,
  formatBytes,
  getStorageInfo,
  readFileText,
  type StorageInfo,
} from '../../services/dataTools';
import { notifications } from '../../services/notifications';
import {
  buildProgressFile,
  compareImport,
  MAX_PROGRESS_FILE_BYTES,
  parseProgressFile,
  progressFileName,
  serializeProgressFile,
  type ImportComparison,
  type ProgressFile,
} from '../../services/progressFile';
import { initStorage } from '../../services/storage/db';
import { getRecoveryState, subscribeRecovery } from '../../services/storage/migrations';
import { Section } from './parts';

type Pending =
  | { kind: 'progress'; name: string; file: ProgressFile; cmp: ImportComparison }
  | { kind: 'backup'; name: string; file: BackupFile; cmp: ImportComparison };

/** Settings > Your data: storage information, backups, recovery and erase. Everything stays on this device. */
export function DataSection() {
  const { t } = useUstaadT();
  const { doc } = useProgressSnapshot();
  const recovery = useSyncExternalStore(subscribeRecovery, getRecoveryState, () => null);
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseText, setEraseText] = useState('');
  const progressInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const eraseInput = useRef<HTMLInputElement>(null);
  const eraseId = useId();

  useEffect(() => {
    let alive = true;
    getStorageInfo().then((i) => alive && setInfo(i), () => undefined);
    return () => {
      alive = false;
    };
  }, [busy]);

  const fail = (key: string, code?: string) =>
    notifications.notify({ key, severity: 'error', title: t(code ? `settings.data.errors.${code}` : 'settings.data.progress.readFailed') });

  const exportProgress = () => {
    const ok = downloadTextFile(progressFileName(), serializeProgressFile(buildProgressFile(doc)));
    notifications.notify(
      ok
        ? { key: 'settings-export', severity: 'success', title: t('settings.data.progress.exported') }
        : { key: 'settings-export', severity: 'error', title: t('settings.data.progress.exportFailed') },
    );
  };

  const exportBackup = async () => {
    setBusy(true);
    try {
      const repos = await initStorage();
      const file = await buildBackup(repos, doc);
      const ok = downloadTextFile(backupFileName(), JSON.stringify(file));
      notifications.notify(
        ok
          ? { key: 'settings-backup', severity: 'success', title: t('settings.data.backup.exported') }
          : { key: 'settings-backup', severity: 'error', title: t('settings.data.progress.exportFailed') },
      );
    } catch {
      notifications.notify({ key: 'settings-backup', severity: 'error', title: t('settings.data.progress.exportFailed') });
    } finally {
      setBusy(false);
    }
  };

  const onPickProgress = async (f: File | undefined) => {
    if (!f) return;
    const read = await readFileText(f, MAX_PROGRESS_FILE_BYTES);
    if (!read.ok) return fail('settings-import', read.tooLarge ? 'tooLarge' : undefined);
    const res = parseProgressFile(read.text);
    if (!res.ok) return fail('settings-import', res.code);
    setPending({ kind: 'progress', name: f.name, file: res.file, cmp: compareImport(doc, res.file.data) });
  };

  const onPickBackup = async (f: File | undefined) => {
    if (!f) return;
    const read = await readFileText(f, MAX_BACKUP_FILE_BYTES);
    if (!read.ok) return fail('settings-restore', read.tooLarge ? 'tooLarge' : undefined);
    const res = parseBackupFile(read.text);
    if (!res.ok) return fail('settings-restore', res.code);
    setPending({ kind: 'backup', name: f.name, file: res.file, cmp: compareImport(doc, res.file.progress) });
  };

  const confirmPending = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending.kind === 'progress') {
        await applyProgressImport(pending.file.data);
        notifications.notify({ key: 'settings-import-done', severity: 'success', title: t('settings.data.progress.done') });
      } else {
        await applyBackupRestore(pending.file, (repos) => buildBackup(repos, doc));
        notifications.notify({ key: 'settings-import-done', severity: 'success', title: t('settings.data.backup.done') });
      }
      setPending(null);
    } catch {
      notifications.saveFailed();
    } finally {
      setBusy(false);
    }
  };

  const doErase = async () => {
    setBusy(true);
    try {
      await eraseAllData();
      window.location.assign('/');
    } catch {
      notifications.notify({ key: 'settings-erase', severity: 'error', title: t('settings.data.erase.failed') });
      setBusy(false);
    }
  };

  const downloadRaw = () => {
    if (recovery?.raw != null) downloadTextFile('ustaad-progress-raw.json', recovery.raw);
  };

  const closeErase = () => {
    setEraseOpen(false);
    setEraseText('');
  };

  const backupSummary = pending?.kind === 'backup' ? summarizeBackup(pending.file) : null;

  return (
    <Section id="data" icon={<Database size={18} />} title={t('settings.data.title')}>
      <p className="u-set__notice" role="note">
        <ShieldCheck size={16} aria-hidden="true" />
        <span>{t('settings.data.notice')}</span>
      </p>

      <div className="u-set__block">
        <h3 className="u-set__h3"><HardDrive size={16} aria-hidden="true" /> {t('settings.data.storage')}</h3>
        {info ? (
          <dl className="u-set__facts" data-testid="storage-info">
            <div><dt>{t('settings.data.mode')}</dt><dd>{t(info.mode === 'indexeddb' ? 'settings.data.modeIndexeddb' : 'settings.data.modeMemory')}</dd></div>
            <div><dt>{t('settings.data.used')}</dt><dd>{info.usage !== null ? formatBytes(info.usage) : t('settings.data.notReported')}</dd></div>
            <div><dt>{t('settings.data.quota')}</dt><dd>{info.quota !== null ? formatBytes(info.quota) : t('settings.data.notReported')}</dd></div>
          </dl>
        ) : (
          <p className="u-set__hint">{t('settings.data.loading')}</p>
        )}
      </div>

      <div className="u-set__block">
        <h3 className="u-set__h3">{t('settings.data.progress.title')}</h3>
        <p className="u-set__hint">{t('settings.data.progress.desc')}</p>
        <div className="u-set__actions">
          <Button leadingIcon={<Download size={16} />} onClick={exportProgress}>{t('settings.data.progress.export')}</Button>
          <Button leadingIcon={<Upload size={16} />} onClick={() => progressInput.current?.click()}>{t('settings.data.progress.import')}</Button>
          <input
            ref={progressInput}
            type="file"
            accept=".json,application/json"
            className="u-sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="import-progress-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void onPickProgress(f);
            }}
          />
        </div>
      </div>

      <div className="u-set__block">
        <h3 className="u-set__h3">{t('settings.data.backup.title')}</h3>
        <p className="u-set__hint">{t('settings.data.backup.desc')}</p>
        <div className="u-set__actions">
          <Button leadingIcon={<Download size={16} />} loading={busy && !pending} onClick={() => void exportBackup()}>{t('settings.data.backup.export')}</Button>
          <Button leadingIcon={<Upload size={16} />} onClick={() => backupInput.current?.click()}>{t('settings.data.backup.restore')}</Button>
          <input
            ref={backupInput}
            type="file"
            accept=".json,application/json"
            className="u-sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="restore-backup-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void onPickBackup(f);
            }}
          />
        </div>
      </div>

      <div className="u-set__block">
        <h3 className="u-set__h3">{t('settings.data.recovery.title')}</h3>
        {recovery ? (
          <>
            <p className="u-set__notice u-set__notice--warn" role="status">
              <TriangleAlert size={16} aria-hidden="true" />
              <span>{t('settings.data.recovery.problem')}</span>
            </p>
            {recovery.raw !== null && (
              <div className="u-set__actions">
                <Button leadingIcon={<Download size={16} />} onClick={downloadRaw}>{t('settings.data.recovery.download')}</Button>
              </div>
            )}
          </>
        ) : (
          <p className="u-set__hint">{t('settings.data.recovery.ok')}</p>
        )}
      </div>

      <div className="u-set__block u-set__block--danger">
        <h3 className="u-set__h3">{t('settings.data.erase.title')}</h3>
        <p className="u-set__hint">{t('settings.data.erase.desc')}</p>
        <div className="u-set__actions">
          <Button variant="danger" leadingIcon={<Trash2 size={16} />} onClick={() => setEraseOpen(true)}>{t('settings.data.erase.button')}</Button>
        </div>
      </div>

      <Dialog
        open={pending !== null}
        onClose={() => !busy && setPending(null)}
        title={pending?.kind === 'backup' ? t('settings.data.backup.dialogTitle') : t('settings.data.progress.dialogTitle')}
        description={pending ? t(pending.kind === 'backup' ? 'settings.data.backup.dialogBody' : 'settings.data.progress.dialogBody', { name: pending.name }) : undefined}
        footer={
          <>
            <Button onClick={() => setPending(null)} disabled={busy}>{t('common.cancel')}</Button>
            <Button variant={pending?.cmp.lowers ? 'danger' : 'primary'} loading={busy} onClick={() => void confirmPending()}>
              {pending?.kind === 'backup' ? t('settings.data.backup.replace') : t('settings.data.progress.replace')}
            </Button>
          </>
        }
      >
        {pending && (
          <>
            <table className="u-set__table" data-testid="import-compare">
              <thead>
                <tr><th scope="col" /><th scope="col">{t('settings.data.progress.colNow')}</th><th scope="col">{t('settings.data.progress.colFile')}</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">{t('settings.data.progress.topics')}</th><td>{pending.cmp.before.topics}</td><td>{pending.cmp.after.topics}</td></tr>
                <tr><th scope="row">{t('settings.data.progress.xp')}</th><td>{pending.cmp.before.xp}</td><td>{pending.cmp.after.xp}</td></tr>
                <tr><th scope="row">{t('settings.data.progress.modules')}</th><td>{pending.cmp.before.modules}</td><td>{pending.cmp.after.modules}</td></tr>
                {backupSummary && (
                  <>
                    <tr><th scope="row">{t('settings.data.backup.projects')}</th><td />
                      <td>{backupSummary.projects}</td></tr>
                    <tr><th scope="row">{t('settings.data.backup.workspaces')}</th><td />
                      <td>{backupSummary.workspaces}</td></tr>
                  </>
                )}
              </tbody>
            </table>
            {pending.cmp.lowers && (
              <p className="u-set__notice u-set__notice--warn" role="alert">
                <TriangleAlert size={16} aria-hidden="true" />
                <span>{t('settings.data.progress.lowers')}</span>
              </p>
            )}
          </>
        )}
      </Dialog>

      <Dialog
        open={eraseOpen}
        onClose={() => !busy && closeErase()}
        title={t('settings.data.erase.dialogTitle')}
        description={t('settings.data.erase.dialogBody')}
        initialFocusRef={eraseInput}
        footer={
          <>
            <Button onClick={closeErase} disabled={busy}>{t('common.cancel')}</Button>
            <Button variant="danger" loading={busy} disabled={eraseText.trim().toUpperCase() !== ERASE_WORD} onClick={() => void doErase()}>
              {t('settings.data.erase.confirm')}
            </Button>
          </>
        }
      >
        <label className="u-set__label" htmlFor={eraseId}>{t('settings.data.erase.inputLabel')}</label>
        <p className="u-set__hint">{t('settings.data.erase.typePrompt', { word: ERASE_WORD })}</p>
        <input
          id={eraseId}
          ref={eraseInput}
          className="u-set__input"
          value={eraseText}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(e) => setEraseText(e.target.value)}
        />
      </Dialog>
    </Section>
  );
}
