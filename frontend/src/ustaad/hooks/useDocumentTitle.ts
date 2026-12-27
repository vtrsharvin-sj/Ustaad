import { useEffect } from 'react';
import { useUstaadT } from '../i18n/useUstaadT';

/**
 * Sets the browser tab title to "<page> — <app name>" in the active language and restores the
 * previous title when the page unmounts. Pass `null` to leave the title alone (for example while
 * a topic is still loading). Velxio's /editor does not use this hook, so its title is unchanged.
 */
export function useDocumentTitle(page: string | null | undefined): void {
  const { t } = useUstaadT();
  const brand = t('app.name');
  useEffect(() => {
    if (!page) return;
    const previous = document.title;
    document.title = `${page} \u2014 ${brand}`;
    return () => {
      document.title = previous;
    };
  }, [page, brand]);
}