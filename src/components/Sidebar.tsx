import { locale, t } from '../i18n';
import type { Course, Task, View } from '../types';
import Icon from './Icons';
import Logo from './Logo';
import SidebarMensa from './SidebarMensa';
import TodayPanel from './TodayPanel';
import { isRemoteConfigured } from '../lib/remote';
import IconButton from './IconButton';

const todayLabel = () =>
  new Date().toLocaleDateString(locale(true), { weekday: 'short', day: 'numeric', month: 'short' });

interface Props {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  view: View;
  onViewChange: (view: View) => void;
  /** Tasks of the active semester, for the Today panel. */
  tasks: Task[];
  courseById: Map<string, Course>;
  onOpenTask: (task: Task) => void;
  onOpenMensa: (date: string) => void;
  onOpenSettings: () => void;
  onOpenSecurity: () => void;
  onOpenHistory?: () => void;
}

export default function Sidebar({
  collapsed,
  onToggleCollapsed,
  view,
  onViewChange,
  tasks,
  courseById,
  onOpenTask,
  onOpenMensa,
  onOpenSettings,
  onOpenSecurity,
  onOpenHistory,
}: Props) {
  return (
    <aside className="sidebar">
      <div className="sidebar__head">
        <Logo className="sidebar__logo" />
        <span className="sidebar__label sidebar__brand">Campus Desk</span>
        <IconButton
          icon={collapsed ? 'chevrons-right' : 'chevrons-left'}
          label={t('sidebar.toggle')}
          size={16}
          title={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
          onClick={onToggleCollapsed}
        />
      </div>

      <nav className="sidebar__section">
        <p className="sidebar__label sidebar__section-title">{t('sidebar.tasks')}</p>
        <button
          type="button"
          className={`nav-item${view === 'kanban' ? ' nav-item--active' : ''}`}
          onClick={() => onViewChange('kanban')}
        >
          <Icon name="kanban" size={15} />
          <span className="sidebar__label">{t('view.kanban')}</span>
        </button>
        <button
          type="button"
          className={`nav-item${view === 'calendar' ? ' nav-item--active' : ''}`}
          onClick={() => onViewChange('calendar')}
        >
          <Icon name="calendar-view" size={15} />
          <span className="sidebar__label">{t('view.calendar')}</span>
          <span className="sidebar__label nav-item__count">{todayLabel()}</span>
        </button>
        <button
          type="button"
          className={`nav-item${view === 'notes' ? ' nav-item--active' : ''}`}
          onClick={() => onViewChange('notes')}
        >
          <Icon name="note" size={15} />
          <span className="sidebar__label">{t('view.notes')}</span>
        </button>
      </nav>

      {isRemoteConfigured() && (
        <nav className="sidebar__section">
          <p className="sidebar__label sidebar__section-title">{t('sidebar.campus')}</p>
          <button
            type="button"
            className={`nav-item${view === 'mensa' ? ' nav-item--active' : ''}`}
            onClick={() => onViewChange('mensa')}
          >
            <Icon name="mensa" size={15} />
            <span className="sidebar__label">{t('view.mensa')}</span>
          </button>
          <SidebarMensa onOpen={onOpenMensa} />
        </nav>
      )}

      <div className="sidebar__section sidebar__section--grow">
        <TodayPanel tasks={tasks} courseById={courseById} onOpenTask={onOpenTask} />
      </div>

      <div className="sidebar__foot">
        <button type="button" className="nav-item" onClick={onOpenSettings}>
          <Icon name="sliders" size={15} />
          <span className="sidebar__label">{t('sidebar.settings')}</span>
        </button>
        {onOpenHistory && (
          <button type="button" className="nav-item" onClick={onOpenHistory}>
            <Icon name="history" size={15} />
            <span className="sidebar__label">{t('sidebar.history')}</span>
          </button>
        )}
        <button type="button" className="nav-item" onClick={onOpenSecurity}>
          <Icon name="user" size={15} />
          <span className="sidebar__label">{t('sidebar.account')}</span>
        </button>
      </div>
    </aside>
  );
}
