/**
 * Single table of Ustaad pages that render inside the AppShell layout route.
 *
 * `App.tsx` nests exactly these paths under `<AppShell/>`, and the navigation config marks a
 * nav item `available` only when its path is listed here. When a later phase builds a page
 * (for example /learn in task 5.12), add its path here and the nav item appears, with no other
 * change. `'/'` is the index route.
 */
export const SHELL_PATHS: readonly string[] = [
  '/', '/learn', '/projects', '/playground', '/concept-lab', '/achievements', '/settings', '/certificate', '/about',
];

/** Normalise 'about' and '/about' to '/about'. */
const norm = (p: string): string => (p.startsWith('/') ? p : `/${p}`);

export function isShellPath(path: string): boolean {
  return SHELL_PATHS.includes(norm(path));
}

// GitHub Pages needs a static directory for browser reloads.
export function projectUrl(id: string) {
  const key = encodeURIComponent(id);
  return import.meta.env.MODE === 'pages' ? '/projects/open/?id=' + key : '/projects/' + key;
}
