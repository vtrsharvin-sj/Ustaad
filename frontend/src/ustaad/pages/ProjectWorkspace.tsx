import { lazy, Suspense, useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { FolderOpen } from 'lucide-react';
import type { WorkspaceMode as EditorWorkspaceMode } from '../../pages/EditorPage';
import { AppShell } from '../components/AppShell/AppShell';
import { OfflineBanner } from '../components/AppShell/OfflineBanner';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ProjectAskPanel } from '../components/Project/ProjectAskPanel';
import { ProjectNameField } from '../components/Project/ProjectNameField';
import { UstaadProviders } from '../components/UstaadProviders';
import { VelxioI18nScope } from '../components/VelxioI18nScope';
import { BeginnerToolbar } from '../components/Workspace/BeginnerToolbar';
import { ModeSwitch } from '../components/Workspace/ModeSwitch';
import { RecoveryBanner } from '../components/Workspace/RecoveryBanner';
import { PanelControls, WorkspaceLayout } from '../components/Workspace/WorkspaceLayout';
import { WorkspaceTopBar } from '../components/Workspace/WorkspaceTopBar';
import { EmptyState } from '../design/components/EmptyState';
import { ErrorCard } from '../design/components/ErrorCard';
import { useAutosave } from '../hooks/useAutosave';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useWorkspaceMode } from '../hooks/useWorkspaceMode';
import { useUstaadT } from '../i18n/useUstaadT';
import { registerProjectFlusher } from '../services/lessonSession';
import { projectWorkspace, useProjectSession, type ProjectSessionStatus } from '../services/projectWorkspace';
import { topicWorkspace } from '../services/topicWorkspace';
import './LessonWorkspace.css';

// EditorPage pulls in Monaco and the simulator, so it loads only on workspace routes.
const EditorPage = lazy(() => import('../../pages/EditorPage').then((m) => ({ default: m.EditorPage })));

function Skeleton({ header }: { header?: React.ReactNode }) {
  const { t } = useUstaadT();
  return (
    <div className="app" data-workspace-mode="loading" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {header}
      <div role="status" aria-label={t('workspace.loading')} className="u-lw__skeleton" />
    </div>
  );
}

function Workspace({ projectId, name }: { projectId: string; name: string }) {
  const { t } = useUstaadT();
  useDocumentTitle(name || t('projectWorkspace.untitled'));
  const [mode] = useWorkspaceMode('project');
  useAutosave({
    onChange: () => projectWorkspace.markDirty(),
    flush: () => void projectWorkspace.flush(),
    journal: () => projectWorkspace.journalNow(),
  });
  const topBar = (
    <WorkspaceTopBar
      lesson={null}
      backTo="/projects"
      backLabel={t('projectWorkspace.back')}
      hideRun={mode === 'advanced'}
      modeSlot={<ModeSwitch context="project" />}
      panelsSlot={<PanelControls compact />}
      titleSlot={<ProjectNameField name={name} onRename={(n) => projectWorkspace.rename(n)} />}
    />
  );
  const editorMode: EditorWorkspaceMode = mode;
  return (
    <div className="u-root u-workspace u-lw" data-testid="project-workspace" data-project-id={projectId}>
      <OfflineBanner />
      <RecoveryBanner kind="project" id={projectId} />
      {mode === 'beginner' && <BeginnerToolbar hideRunStop />}
      <WorkspaceLayout
        mode={mode}
        topicKey={projectId}
        showPanelControls={false}
        main={
          <ErrorBoundary label="Editor">
            <Suspense fallback={<Skeleton header={<WorkspaceTopBar lesson={null} hideRun backTo="/projects" backLabel={t('projectWorkspace.back')} />} />}>
              <VelxioI18nScope>
                <EditorPage workspaceMode={editorMode} workspaceHeader={topBar} />
              </VelxioI18nScope>
            </Suspense>
          </ErrorBoundary>
        }
        tutor={
          <ErrorBoundary label="Ask Ustaad">
            <ProjectAskPanel projectName={name} />
          </ErrorBoundary>
        }
      />
    </div>
  );
}

/** Missing, damaged or unreadable project: a friendly page in the app shell with a way back. */
function ProblemPage({ status, projectId }: { status: Extract<ProjectSessionStatus, 'missing' | 'corrupt' | 'error'>; projectId: string }) {
  const { t } = useUstaadT();
  return (
    <div className="u-page" data-testid={status === 'missing' ? 'project-missing' : status === 'corrupt' ? 'project-corrupt' : 'project-error'}>
      {status === 'missing' ? (
        <EmptyState
          illustration={<FolderOpen size={40} />}
          title={t('projectWorkspace.notFoundTitle')}
          body={t('projectWorkspace.notFoundBody')}
          action={
            <Link to="/projects" className="uc uc-btn uc-btn--primary">
              {t('projectWorkspace.toProjects')}
            </Link>
          }
        />
      ) : (
        <>
          <ErrorCard
            title={status === 'corrupt' ? t('projectWorkspace.corruptTitle') : t('projectWorkspace.loadFailedTitle')}
            message={status === 'corrupt' ? t('projectWorkspace.corruptBody') : t('projectWorkspace.loadFailedBody')}
            onRetry={status === 'error' ? () => void projectWorkspace.open(projectId) : undefined}
          />
          <div className="u-page__actions">
            <Link to="/projects" className="uc uc-btn uc-btn--secondary">
              {t('projectWorkspace.toProjects')}
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

function Loading() {
  const { t } = useUstaadT();
  return (
    <div className="u-root u-workspace u-lw" data-testid="project-loading">
      <Skeleton header={<WorkspaceTopBar lesson={null} hideRun backTo="/projects" backLabel={t('projectWorkspace.back')} />} />
    </div>
  );
}

/** /projects/:projectId. An unknown or damaged project shows a friendly page with a link back to My Projects. */
export function ProjectWorkspace() {
  const { projectId: pathId } = useParams();
  const [params] = useSearchParams();
  const projectId = pathId ?? params.get('id') ?? '';
  const session = useProjectSession();

  useEffect(() => {
    // Starting a topic from here first writes this project's pending changes.
    registerProjectFlusher(() => projectWorkspace.flush());
    void (async () => {
      // A topic that was open a moment ago keeps its unsaved changes.
      await topicWorkspace.flush();
      await projectWorkspace.open(projectId);
    })();
    // Leaving saves the project; the next workspace to open detaches it from the canvas.
    return () => {
      registerProjectFlusher(null);
      void projectWorkspace.close();
    };
  }, [projectId]);

  const current = session.id === projectId ? session.status : 'loading';
  if (current === 'missing' || current === 'corrupt' || current === 'error') {
    // AppShell brings its own providers, so it is not nested inside another UstaadProviders.
    return (
      <AppShell>
        <ProblemPage status={current} projectId={projectId} />
      </AppShell>
    );
  }
  return (
    <UstaadProviders>
      {current === 'ready' ? <Workspace projectId={projectId} name={session.name} /> : <Loading />}
    </UstaadProviders>
  );
}
