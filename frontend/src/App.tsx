import { lazy, Suspense, useEffect, type ReactElement } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import {
  Dashboard,
  LearningPath,
  Achievements,
  Certificate,
  About,
  NotFound,
  LessonWorkspace,
  Projects,
  ProjectWorkspace,
  Playground,
  ConceptLab,
  Settings,
} from './ustaad/pages';
import { AppShell } from './ustaad/components/AppShell/AppShell';
import { isShellPath } from './ustaad/routes';
import { OnboardingGate } from './ustaad/components/OnboardingGate';
import { Onboarding } from './ustaad/pages/lazyOnboarding';
// Login, Register, ForgotPassword, ResetPassword, Admin, UserProfile,
// Project, ProjectById â€” moved to the pro overlay in Phase 3 of the
// OSS split. They register themselves via registerProRoutes() inside
// mountPro() and appear under /login, /admin, /:username etc. only when
// the overlay is loaded.
// Heavy pages are lazy so the Ustaad home does not load the editor, Monaco or the simulator.
const EditorPage = lazy(() => import('./pages/EditorPage').then((m) => ({ default: m.EditorPage })));
const ExamplesPage = lazy(() => import('./pages/ExamplesPage').then((m) => ({ default: m.ExamplesPage })));
const ExampleDetailPage = lazy(() =>
  import('./pages/ExampleDetailPage').then((m) => ({ default: m.ExampleDetailPage })),
);
const ExampleEditorPage = lazy(() =>
  import('./pages/ExampleEditorPage').then((m) => ({ default: m.ExampleEditorPage })),
);
const ImageToCodePage = lazy(() =>
  import('./pages/ImageToCodePage').then((m) => ({ default: m.ImageToCodePage })),
);
// Dev-only component gallery. The ternary lets the bundler drop the dynamic import in production.
const ComponentGallery = import.meta.env.DEV
  ? lazy(() => import('./ustaad/pages/dev/ComponentGallery').then((m) => ({ default: m.ComponentGallery })))
  : null;
const WorkspaceHarness = import.meta.env.DEV
  ? lazy(() => import('./ustaad/pages/dev/WorkspaceHarness').then((m) => ({ default: m.WorkspaceHarness })))
  : null;
import { LocaleSync } from './i18n/LocaleSync';
import { NON_DEFAULT_LOCALES } from './i18n/config';
import { useProRoutes, useProRoutesSettled } from './lib/proRoutes';
import { triggerSessionCheck } from './lib/proSession';
import { MessageDialogHost } from './components/ui/MessageDialogHost';
// The docked /editor tutor imports the simulator store (and with it the MCU emulators), so it is lazy:
// the Ustaad home must not load avr8js or rp2040js up front (task 17.3).
const UstaadMount = lazy(() => import('./components/ustaad/UstaadPanel').then((m) => ({ default: m.UstaadMount })));
import './App.css';

/**
 * Single source of truth for the route tree. Each entry is registered
 * twice in <Routes> below: once at the root (default locale) and once
 * nested under each non-default locale prefix (e.g. `/es/editor`).
 *
 * Index entries (path === '') belong to the locale-prefixed parent's
 * `index` slot â€” they render at exactly `/<locale>/`.
 */
/**
 * Root route. The OSS build IS the editor, so '/' goes straight there â€”
 * unless a private overlay claims the home page (velxio.dev's landing
 * registers itself with `index: true` via registerProRoutes). Until the
 * overlay's dynamic import settles we render nothing rather than redirect:
 * bouncing a velxio.dev visitor into the editor because the landing was
 * 300ms away from registering would be a race, and the prerendered SEO
 * fallback covers the blank moment for crawlers.
 */
function RootRoute(): ReactElement | null {
  const proRoutes = useProRoutes();
  const settled = useProRoutesSettled();
  const proHome = proRoutes.find((r) => r.index);
  if (proHome) return proHome.element;
  if (import.meta.env.VITE_PRO_BUILD && !settled) return null;
  return <Dashboard />;
}

// First run: '/' redirects to /onboarding until the learner has finished or skipped it.
const ROOT_ELEMENT: ReactElement = (
  <OnboardingGate>
    <RootRoute />
  </OnboardingGate>
);

const ROUTES: { path: string; element: ReactElement; index?: boolean }[] = [
  { path: '/', element: ROOT_ELEMENT, index: true },
  { path: 'editor', element: <EditorPage /> },
  { path: 'about', element: <About /> },
  { path: 'onboarding', element: <Onboarding /> },
  { path: 'learn', element: <LearningPath /> },
  { path: 'projects', element: <Projects /> },
  { path: 'projects/open', element: <ProjectWorkspace /> },
  { path: 'projects/:projectId', element: <ProjectWorkspace /> },
  { path: 'playground', element: <Playground /> },
  { path: 'concept-lab', element: <ConceptLab /> },
  { path: 'settings', element: <Settings /> },
  { path: 'achievements', element: <Achievements /> },
  { path: 'certificate', element: <Certificate /> },
  { path: 'learn/:lessonId', element: <LessonWorkspace /> },
  { path: 'examples', element: <ExamplesPage /> },
  // /examples/<id> = SEO landing (preview, badges, "Open in Simulator" CTA).
  // /example/<id>  = live editor with the example pre-loaded; the URL
  //                  stays pinned so links are shareable + bookmarkable.
  // Singular vs plural is intentional â€” Google indexes the plural landings.
  { path: 'examples/:exampleId', element: <ExampleDetailPage /> },
  { path: 'example/:exampleId', element: <ExampleEditorPage /> },
  // Standalone tool: image to monochrome C byte array for OLED displays.
  { path: 'tools/image-to-code', element: <ImageToCodePage /> },
  // Everything a VISITOR sees â€” landing, about, pricing, docs, the SEO
  // simulator landings, version showcases â€” moved to the pro overlay
  // (registerProRoutes, see pro pages/marketing). The OSS build is the
  // editor; it ships no marketing site.
];

/**
 * The default locale (English) is served at the root with NO `/en` prefix, so
 * `/en/...` matches no route and renders blank. People reasonably guess `/en/`
 * by analogy with `/es/`, `/zh-cn/`, â€¦ â€” redirect them to the prefix-free path
 * (`/en/project/x` â†’ `/project/x`, `/en` â†’ `/`) instead of a blank page. This
 * keeps the canonical no-prefix English URLs (good for SEO) while handling the
 * guessed ones gracefully.
 */
function EnPrefixRedirect() {
  const { pathname, search, hash } = useLocation();
  const stripped = pathname.replace(/^\/en(?=\/|$)/, '');
  return <Navigate to={(stripped || '/') + search + hash} replace />;
}

/** Shown while a lazy page loads. Uses the Ustaad background so there is no white flash. */
function RouteFallback(): ReactElement {
  return (
    <div
      role="status"
      aria-label="Loading"
      style={{ minHeight: '100vh', background: 'var(--u-bg, #0B1020)' }}
    />
  );
}

function App() {
  // Pro overlay registers extra routes (login, register, admin, profile,
  // project-by-slug, â€¦) via registerProRoutes() inside mountPro(). The
  // subscription is sync external store, so any registration after the
  // initial render triggers a re-render â€” no Not-Found flash for routes
  // the overlay was about to add.
  const proRoutes = useProRoutes();
  // Index entries from the overlay are rendered by RootRoute (the OSS '/'
  // slot); mapping them here too would mount a second conflicting Route.
  // A pro route with the same path replaces the OSS one (e.g. the marketing /about).
  const proExtra = proRoutes.filter((r) => !r.index);
  const proPaths = new Set(proExtra.map((r) => r.path));
  const allRoutes = [...ROUTES.filter((r) => r.index || !proPaths.has(r.path)), ...proExtra];
  // Ustaad pages (see ustaad/routes.ts) render inside the AppShell layout route. When the pro
  // overlay claims '/', that page is the overlay's own and stays outside the shell.
  const proHome = proRoutes.some((r) => r.index);
  const isShellRoute = (r: (typeof allRoutes)[number]) =>
    !proExtra.includes(r) && (r.index ? !proHome : isShellPath(r.path));
  const shellRoutes = allRoutes.filter(isShellRoute);
  const plainRoutes = allRoutes.filter((r) => !isShellRoute(r));

  useEffect(() => {
    // Pro overlay's mountPro() registers a session-check callback that
    // resolves the JWT cookie into a user object. No-op in OSS without
    // the overlay.
    triggerSessionCheck();
    // #root-seo is a static SEO fallback in index.html (position:absolute,
    // visibility:hidden). It still contributes to document scrollHeight, so
    // every page got a phantom scroll the size of the prerendered SEO body.
    document.getElementById('root-seo')?.remove();
  }, []);

  return (
    <Router basename={import.meta.env.BASE_URL}>
      <LocaleSync>
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Default locale (English), no URL prefix. Ustaad pages nest under the AppShell layout route (sidebar, top bar, banners).
              Velxio routes below render exactly as before. */}
          <Route element={<AppShell />}>
            {shellRoutes.map((r) =>
              r.index ? (
                <Route key="root" path="/" element={r.element} />
              ) : (
                <Route key={r.path} path={`/${r.path}`} element={r.element} />
              )
            )}
            <Route path="*" element={<NotFound />} />
          </Route>
          {plainRoutes.map((r) =>
            r.index ? (
              <Route key="root" path="/" element={r.element} />
            ) : (
              <Route key={r.path} path={`/${r.path}`} element={r.element} />
            )
          )}

          {/*
            Non-default locales â€” same routes nested under `/<locale>/`.
            We register one branch per locale rather than a `:lang` param
            so React Router doesn't accidentally swallow real top-level
            paths like `/circuit-simulator` as a locale segment.
          */}
          {NON_DEFAULT_LOCALES.map((locale) => (
            <Route key={`locale-${locale}`} path={`/${locale}`}>
              <Route element={<AppShell />}>
                {shellRoutes.map((r) =>
                  r.index ? (
                    <Route key={`${locale}-root`} index element={r.element} />
                  ) : (
                    <Route key={`${locale}-${r.path}`} path={r.path} element={r.element} />
                  )
                )}
              </Route>
              {plainRoutes.map((r) =>
                r.index ? (
                  <Route key={`${locale}-root`} index element={r.element} />
                ) : (
                  <Route
                    key={`${locale}-${r.path}`}
                    path={r.path}
                    element={r.element}
                  />
                )
              )}
            </Route>
          ))}

          {/* `/en/...` is the default locale spelled out â€” redirect to the
              canonical prefix-free path instead of rendering a blank page. */}
          <Route path="/en/*" element={<EnPrefixRedirect />} />
          {ComponentGallery && <Route path="/ustaad-dev/components" element={<ComponentGallery />} />}
          {WorkspaceHarness && <Route path="/ustaad-dev/workspace" element={<WorkspaceHarness />} />}
        </Routes>
        </Suspense>
      </LocaleSync>
      {/* Global alert() replacement â€” opened from anywhere (React or plain
          .ts) via showMessageDialog() in store/useMessageDialogStore. */}
      <MessageDialogHost />
      {/* Ustaad tutor: part of the main tree (no second React root), so it
          shares context and its own error boundary contains failures. */}
      <Suspense fallback={null}>
        <UstaadMount />
      </Suspense>
    </Router>
  );
}

export default App;
