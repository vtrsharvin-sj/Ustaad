import { projectUrl } from '../routes';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CircuitBoard, FlaskConical } from 'lucide-react';
import { Button, Card } from '../design/components';
import { Illustration } from '../design/illustrations';
import { BOARD_ART } from '../components/Dashboard/RecentProjects';
import { boardLabel } from '../components/Projects/ProjectCard';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useUstaadT } from '../i18n/useUstaadT';
import { registerTemplates, templateEntries } from '../projects/templates';
import { notifications } from '../services/notifications';
import type { ProjectTemplateEntry } from '../services/projectActions';
import { projectsStore } from '../services/projectsStore';
import { updatePrefs } from '../services/storage/prefs';
import './Playground.css';

registerTemplates();

/**
 * /playground: start building without a topic. "Empty Uno canvas" creates a new personal project with one
 * Arduino Uno and opens it in Advanced mode (the full simulator). A template starts from a topic's verified
 * circuit. Everything is saved in My Projects on this device.
 */
export function Playground() {
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.playground'));
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const templates = templateEntries();

  const start = async (template?: ProjectTemplateEntry) => {
    if (busy) return;
    setBusy(template?.id ?? 'empty');
    try {
      if (!template) updatePrefs({ projectWorkspaceMode: 'advanced' });
      const doc = await projectsStore.create(
        template
          ? { name: template.name, board: template.board, payload: template.createPayload() }
          : { name: t('playground.projectName') },
      );
      navigate(projectUrl(doc.id));
    } catch (e) {
      setBusy(null);
      notifications.notify({
        key: 'project-create-failed',
        severity: 'error',
        title: t('projects.createFailed'),
        description: e instanceof Error ? e.message : String(e),
      });
    }
  };

  return (
    <div className="u-play">
      <header className="u-play__head">
        <span className="u-play__icon" aria-hidden="true">
          <FlaskConical size={28} />
        </span>
        <div className="u-play__intro">
          <h1 className="u-play__title">{t('nav.playground')}</h1>
          <p className="u-play__lead">{t('playground.lead')}</p>
        </div>
      </header>

      <Card className="u-play__start">
        <div className="u-play__start-art" aria-hidden="true">
          <Illustration id="uno" />
        </div>
        <div className="u-play__start-main">
          <h2 className="u-play__h2">{t('playground.emptyTitle')}</h2>
          <p className="u-play__muted">{t('playground.emptyBody')}</p>
          <div className="u-play__actions">
            <Button
              variant="primary"
              size="lg"
              loading={busy === 'empty'}
              disabled={!!busy && busy !== 'empty'}
              trailingIcon={<ArrowRight size={18} />}
              onClick={() => void start()}
              data-testid="playground-start"
            >
              {t('playground.start')}
            </Button>
            <Link to="/projects" className="u-play__link">
              {t('playground.myProjects')}
            </Link>
          </div>
        </div>
      </Card>

      <section className="u-play__sec" aria-labelledby="u-play-tpl">
        <h2 id="u-play-tpl" className="u-play__h2">{t('projects.templatesTitle')}</h2>
        <p className="u-play__muted">{t('playground.templatesBody')}</p>
        <ul className="u-play__grid">
          {templates.map((tpl) => (
            <li key={tpl.id}>
              <Card
                as="button"
                interactive
                padding="none"
                className="u-play__tpl"
                // Card renders a <button> here, so `disabled` reaches the element.
                {...({ disabled: !!busy } as React.HTMLAttributes<HTMLElement>)}
                aria-busy={busy === tpl.id || undefined}
                onClick={() => void start(tpl)}
                data-testid={`template-${tpl.id}`}
              >
                <span className="u-play__tpl-art" aria-hidden="true">
                  <Illustration id={BOARD_ART[tpl.board] ?? 'uno'} />
                </span>
                <span className="u-play__tpl-body">
                  <span className="u-play__tpl-name">{tpl.name}</span>
                  <span className="u-play__tpl-desc">{tpl.description}</span>
                  <span className="u-play__tpl-board">
                    <CircuitBoard size={14} aria-hidden="true" /> {boardLabel(tpl.board)}
                  </span>
                </span>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
