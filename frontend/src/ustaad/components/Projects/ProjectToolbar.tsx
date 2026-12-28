import { useId } from 'react';
import { Search, X } from 'lucide-react';
import { ALL_BOARDS, PROJECT_SORTS, type ProjectSort } from '../../core/projectList';
import { useUstaadT } from '../../i18n/useUstaadT';
import { boardLabel } from './ProjectCard';

export interface ProjectToolbarProps {
  query: string;
  onQuery: (q: string) => void;
  board: string;
  boards: readonly string[];
  onBoard: (b: string) => void;
  sort: ProjectSort;
  onSort: (s: ProjectSort) => void;
}

/** Search, board filter and sort. */
export function ProjectToolbar(p: ProjectToolbarProps) {
  const { t } = useUstaadT();
  const ids = { q: useId(), b: useId(), s: useId() };

  return (
    <div className="u-ptool" role="search" aria-label={t('projects.toolbarLabel')}>
      <div className="u-ptool__field u-ptool__field--search">
        <label htmlFor={ids.q} className="u-ptool__label">{t('projects.search')}</label>
        <div className="u-ptool__searchbox">
          <Search size={16} aria-hidden="true" className="u-ptool__icon" />
          <input
            id={ids.q}
            type="search"
            className="u-pinput u-pinput--search"
            value={p.query}
            placeholder={t('projects.searchPlaceholder')}
            onChange={(e) => p.onQuery(e.target.value)}
            autoComplete="off"
          />
          {p.query && (
            <button type="button" className="u-ptool__clear" aria-label={t('projects.clearSearch')} onClick={() => p.onQuery('')}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="u-ptool__field">
        <label htmlFor={ids.b} className="u-ptool__label">{t('projects.boardFilter')}</label>
        <select id={ids.b} className="u-pinput" value={p.board} onChange={(e) => p.onBoard(e.target.value)}>
          <option value={ALL_BOARDS}>{t('projects.allBoards')}</option>
          {p.boards.map((b) => (
            <option key={b} value={b}>{boardLabel(b)}</option>
          ))}
        </select>
      </div>
      <div className="u-ptool__field">
        <label htmlFor={ids.s} className="u-ptool__label">{t('projects.sortBy')}</label>
        <select id={ids.s} className="u-pinput" value={p.sort} onChange={(e) => p.onSort(e.target.value as ProjectSort)}>
          {PROJECT_SORTS.map((s) => (
            <option key={s} value={s}>{t(`projects.sort.${s}`)}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
