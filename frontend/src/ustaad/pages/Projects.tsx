import { projectUrl } from '../routes';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderOpen, Plus, SearchX } from 'lucide-react';
import { Button, Card, EmptyState, ErrorCard, Skeleton } from '../design/components';
import { DeleteDialog } from '../components/Projects/DeleteDialog';
import { ImportButton } from '../components/Projects/ImportButton';
import { ProjectCard, boardLabel } from '../components/Projects/ProjectCard';
import { ProjectToolbar } from '../components/Projects/ProjectToolbar';
import { RenameDialog } from '../components/Projects/RenameDialog';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useProjects } from '../hooks/useProjects';
import { useUstaadT } from '../i18n/useUstaadT';
import {
  getProjectAction,
  getProjectImporter,
  getProjectTemplates,
  projectActionsVersion,
  subscribeProjectActions,
  type ProjectTemplateEntry,
} from '../services/projectActions';
import { notifications } from '../services/notifications';
import type { ProjectDoc } from '../services/storage/types';
import { registerProjectFileActions } from '../services/projectFile';
import { registerTemplates } from '../projects/templates';
import './Projects.css';

// Export, Import and the starter templates (tasks 15.5 and 15.7).
registerProjectFileActions();
registerTemplates();

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** /projects: the learner's own projects. Topic workspaces are stored separately and never appear here. */
export function Projects() {
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.projects'));
  const navigate = useNavigate();
  const projects = useProjects();
  useSyncExternalStore(subscribeProjectActions, projectActionsVersion);
  const templates = getProjectTemplates();
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<ProjectDoc | null>(null);
  const [deleting, setDeleting] = useState<ProjectDoc | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const createProject = async (template?: ProjectTemplateEntry) => {
    if (creating) return;
    setCreating(true);
    try {
      const doc = await projects.create(
        template
          ? { name: template.name, board: template.board, payload: template.createPayload() }
          : {},
      );
      navigate(projectUrl(doc.id));
    } catch (e) {
      notifications.notify({ key: 'project-create-failed', severity: 'error', title: t('projects.createFailed'), description: errText(e) });
      setCreating(false);
    }
  };

  const doRename = async (p: ProjectDoc, name: string) => {
    try {
      await projects.rename(p.id, name);
      setRenaming(null);
      notifications.notify({ key: 'project-renamed', severity: 'success', title: t('projects.renamed', { name }) });
    } catch (e) {
      notifications.notify({ key: 'project-rename-failed', severity: 'error', title: t('projects.renameFailed'), description: errText(e) });
    }
  };

  const doDuplicate = async (p: ProjectDoc) => {
    try {
      const copy = await projects.duplicate(p.id);
      if (copy) notifications.notify({ key: 'project-duplicated', severity: 'success', title: t('projects.duplicated', { name: copy.name }) });
    } catch (e) {
      notifications.notify({ key: 'project-duplicate-failed', severity: 'error', title: t('projects.duplicateFailed'), description: errText(e) });
    }
  };

  const doDelete = async (p: ProjectDoc) => {
    try {
      await projects.remove(p.id);
      setDeleting(null);
      notifications.notify({ key: 'project-deleted', severity: 'success', title: t('projects.deleted', { name: p.name }) });
      // The card that opened the dialog is gone, so focus goes to the page heading rather than to <body>.
      requestAnimationFrame(() => heading.current?.focus());
    } catch (e) {
      notifications.notify({ key: 'project-delete-failed', severity: 'error', title: t('projects.deleteFailed'), description: errText(e) });
    }
  };

  const doExport = async (p: ProjectDoc) => {
    const handler = getProjectAction('export');
    if (!handler) return;
    try {
      await handler(p);
    } catch (e) {
      notifications.notify({ key: 'project-export-failed', severity: 'error', title: t('projects.exportFailed'), description: errText(e) });
    }
  };

  const doImport = async (file: File) => {
    const importer = getProjectImporter();
    if (!importer) return;
    try {
      await importer.importFile(file);
      await projects.retry();
      notifications.notify({ key: 'project-imported', severity: 'success', title: t('projects.imported') });
    } catch (e) {
      notifications.notify({ key: 'project-import-failed', severity: 'error', title: t('projects.importFailed'), description: errText(e) });
    }
  };

  const total = projects.all.length;
  const count = projects.filtering
    ? t('projects.countFiltered', { shown: projects.visible.length, total })
    : t('projects.count', { count: total });

  let body: React.ReactNode;
  if (projects.loading) {
    body = (
      <div className="u-pgrid" role="status" aria-busy="true" aria-label={t('common.loading')}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={232} className="u-pgrid__skel" />
        ))}
      </div>
    );
  } else if (projects.error) {
    body = <ErrorCard title={t('projects.errorTitle')} message={projects.error} onRetry={projects.retry} />;
  } else if (total === 0) {
    body = (
      <>
        <EmptyState
          illustration={<FolderOpen size={32} />}
          title={t('projects.emptyTitle')}
          body={t('projects.emptyBody')}
          action={
            <Button variant="primary" leadingIcon={<Plus size={16} />} loading={creating} onClick={() => void createProject()}>
              {t('projects.createFirst')}
            </Button>
          }
        />
        {templates.length > 0 && (
          <section className="u-ptpl" aria-labelledby="u-ptpl-title">
            <h2 id="u-ptpl-title" className="u-ptpl__title">{t('projects.templatesTitle')}</h2>
            <ul className="u-ptpl__grid">
              {templates.map((tpl) => (
                <li key={tpl.id}>
                  <Card as="button" interactive className="u-ptpl__card" onClick={() => void createProject(tpl)}>
                    <span className="u-ptpl__name">{tpl.name}</span>
                    {tpl.description && <span className="u-ptpl__desc">{tpl.description}</span>}
                    <span className="u-ptpl__board">{boardLabel(tpl.board)}</span>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  } else if (projects.visible.length === 0) {
    body = (
      <EmptyState
        illustration={<SearchX size={32} />}
        title={t('projects.noMatchTitle')}
        body={t('projects.noMatchBody')}
        action={<Button variant="secondary" onClick={projects.clearFilters}>{t('projects.clearFilters')}</Button>}
      />
    );
  } else {
    body = (
      <ul className="u-pgrid">
        {projects.visible.map((p) => (
          <li key={p.id}>
            <ProjectCard
              project={p}
              onRename={setRenaming}
              onDuplicate={(x) => void doDuplicate(x)}
              onDelete={setDeleting}
              onExport={(x) => void doExport(x)}
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="u-projects">
      <header className="u-projects__head">
        <div className="u-projects__intro">
          <h1 ref={heading} tabIndex={-1} className="u-projects__title">{t('nav.projects')}</h1>
          <p className="u-projects__lead">{t('projects.lead')}</p>
        </div>
        <div className="u-projects__actions">
          <ImportButton onFile={(f) => void doImport(f)} />
          <Button variant="primary" leadingIcon={<Plus size={16} />} loading={creating} onClick={() => void createProject()}>
            {t('projects.new')}
          </Button>
        </div>
      </header>

      {total > 0 && (
        <ProjectToolbar
          query={projects.query}
          onQuery={projects.setQuery}
          board={projects.board}
          boards={projects.boards}
          onBoard={projects.setBoard}
          sort={projects.sort}
          onSort={projects.setSort}
        />
      )}
      {!projects.loading && !projects.error && total > 0 && (
        <p className="u-projects__count" role="status">{count}</p>
      )}

      {body}

      <RenameDialog
        project={renaming}
        otherNames={projects.all.filter((p) => p.id !== renaming?.id).map((p) => p.name)}
        onClose={() => setRenaming(null)}
        onSubmit={doRename}
      />
      <DeleteDialog project={deleting} onClose={() => setDeleting(null)} onConfirm={doDelete} />
    </div>
  );
}
