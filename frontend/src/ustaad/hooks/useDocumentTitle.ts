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
    const wanted = `${page} \u2014 ${brand}`;
    document.title = wanted;
    // The topic workspace embeds Velxio's EditorPage, which is lazy-loaded and sets its own
    // SEO title (useSEO) when it mounts. Re-apply ours whenever something else replaces it.
    const observer =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
            if (document.title !== wanted) document.title = wanted;
          });
    observer?.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer?.disconnect();
      document.title = previous;
    };
  }, [page, brand]);
}