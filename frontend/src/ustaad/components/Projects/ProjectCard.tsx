import { projectUrl } from '../../routes';
import { useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Download, ExternalLink, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { Card } from '../../design/components';
import { Illustration } from '../../design/illustrations';
import { useUstaadT } from '../../i18n/useUstaadT';
import {
  getProjectAction,
  projectActionsVersion,
  subscribeProjectActions,
} from '../../services/projectActions';
import type { ProjectDoc } from '../../services/storage/types';
import { BOARD_ART, relativeTime } from '../Dashboard/RecentProjects';
import { BOARD_NAMES } from '../Dashboard/editorLinks';
import { PopoverMenu, type MenuItem } from '../AppShell/PopoverMenu';
import { useNavigate } from 'react-router-dom';

export interface ProjectCardProps {
  project: ProjectDoc;
  onRename: (p: ProjectDoc) => void;
  onDuplicate: (p: ProjectDoc) => void;
  onDelete: (p: ProjectDoc) => void;
  onExport: (p: ProjectDoc) => void;
}

export const boardLabel = (board: string): string => BOARD_NAMES[board as keyof typeof BOARD_NAMES] ?? board;

/** One project: thumbnail (or board illustration), name, board and last edit time, with an overflow menu. */
export function ProjectCard({ project, onRename, onDuplicate, onDelete, onExport }: ProjectCardProps) {
  const { t, lng } = useUstaadT();
  const navigate = useNavigate();
  // Export only shows once something has registered a handler for it.
  useSyncExternalStore(subscribeProjectActions, projectActionsVersion);
  const canExport = !!getProjectAction('export');
  const edited = t('dashboard.recent.edited', { when: relativeTime(project.updatedAt, lng) });

  const items: MenuItem[] = [
    { id: 'open', label: t('projects.menu.open'), icon: <ExternalLink size={16} />, onSelect: () => navigate(projectUrl(project.id)) },
    { id: 'rename', label: t('projects.menu.rename'), icon: <Pencil size={16} />, onSelect: () => onRename(project) },
    { id: 'duplicate', label: t('projects.menu.duplicate'), icon: <Copy size={16} />, onSelect: () => onDuplicate(project) },
  ];
  if (canExport) {
    items.push({ id: 'export', label: t('projects.menu.export'), icon: <Download size={16} />, onSelect: () => onExport(project) });
  }
  items.push({ id: 'delete', label: t('projects.menu.delete'), icon: <Trash2 size={16} />, onSelect: () => onDelete(project) });

  return (
    <Card padding="none" className="u-pcard">
      <Link to={projectUrl(project.id)} className="u-pcard__link" tabIndex={-1} aria-hidden="true">
        <div className="u-pcard__thumb">
          {project.thumbnail ? (
            <img src={project.thumbnail} alt="" loading="lazy" />
          ) : (
            <Illustration id={BOARD_ART[project.board] ?? 'uno'} />
          )}
        </div>
      </Link>
      <div className="u-pcard__info">
        <div className="u-pcard__text">
          <h3 className="u-pcard__name">
            <Link to={projectUrl(project.id)} className="u-pcard__open">{project.name}</Link>
          </h3>
          <p className="u-pcard__meta">
            <span>{boardLabel(project.board)}</span>
            <span aria-hidden="true">{'\u00b7'}</span>
            <time dateTime={project.updatedAt}>{edited}</time>
          </p>
        </div>
        <PopoverMenu
          label={t('projects.menuFor', { name: project.name })}
          triggerClassName="u-pcard__menu"
          trigger={<MoreVertical size={18} aria-hidden="true" />}
          items={items}
        />
      </div>
    </Card>
  );
}
