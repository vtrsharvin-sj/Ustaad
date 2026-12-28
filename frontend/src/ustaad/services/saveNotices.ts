// Notifications for failed saves (task 15.3). A full disk is shown at once and stays until the save works
// again, with an Export action so the learner can keep the work. Other failures are shown on the second
// consecutive failure, so one transient error does not nag.
import { ustaadI18n } from '../i18n/instance';
import type { AutosaveFailure } from './autosave';
import { notifications } from './notifications';
import { triggerDownloadVlx } from '../../utils/vlxFile';

const QUOTA_KEY = 'save-quota';
const FAILED_KEY = 'save-failed';
let ids: { quota?: number; failed?: number } = {};

/** Download the work that is open on the canvas as a .vlx file. */
export function exportOpenWorkspace(name?: string): void {
  try {
    triggerDownloadVlx({ name });
  } catch {
    /* the notification stays so the learner can try again */
  }
}

export function reportSaveFailure(f: AutosaveFailure, exportName?: string): void {
  const t = ustaadI18n.t.bind(ustaadI18n);
  if (f.quota) {
    ids.quota = notifications.notify({
      key: QUOTA_KEY,
      severity: 'error',
      title: t('autosave.quotaTitle'),
      description: t('autosave.quotaBody'),
      action: { label: t('autosave.exportProject'), onClick: () => exportOpenWorkspace(exportName) },
    });
    return;
  }
  if (f.attempt >= 2) {
    ids.failed = notifications.notify({
      key: FAILED_KEY,
      severity: 'error',
      title: t('notify.saveFailed'),
      description: t('notify.saveFailedHint'),
      action: { label: t('autosave.exportProject'), onClick: () => exportOpenWorkspace(exportName) },
    });
  }
}

/** A save worked: remove the failure notices. */
export function clearSaveFailure(): void {
  if (ids.quota !== undefined) notifications.dismiss(ids.quota);
  if (ids.failed !== undefined) notifications.dismiss(ids.failed);
  ids = {};
}
