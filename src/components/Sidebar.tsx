import type { Course, Task, View } from '../types';
import Icon from './Icons';
import Logo from './Logo';
import SidebarMensa from './SidebarMensa';
import TodayPanel from './TodayPanel';
import { isRemoteConfigured } from '../lib/remote';
import type { Occurrence, Timetable } from '../lib/timetable';

const todayLabel = () =>
  new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

interface Props {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  view: View;
  onViewChange: (view: View) => void;
  /** Tasks of the active semester, for the Today panel. */
  tasks: Task[];
  courseById: Map<string, Course>;
  timetable: Timetable;
  onOpenTask: (task: Task) => void;
  onOpenSession: (occ: Occurrence, anchor: HTMLElement) => void;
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
  timetable,
  onOpenTask,
  onOpenSession,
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
        <button
          type="button"
          className="sidebar__collapse"
          onClick={onToggleCollapsed}
          aria-label="Toggle sidebar"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <Icon name={collapsed ? 'chevrons-right' : 'chevrons-left'} />
        </button>
      </div>

      <nav className="sidebar__section">
        <p className="sidebar__label sidebar__section-title">Tasks</p>
        <button
          type="button"
          className={`nav-item${view === 'kanban' ? ' nav-item--active' : ''}`}
          onClick={() => onViewChange('kanban')}
        >
          <Icon name="kanban" size={15} />
          <span className="sidebar__label">Kanban</span>
        </button>
        <button
          type="button"
          className={`nav-item${view === 'calendar' ? ' nav-item--active' : ''}`}
          onClick={() => onViewChange('calendar')}
        >
          <Icon name="calendar-view" size={15} />
          <span className="sidebar__label">Calendar</span>
          <span className="sidebar__label nav-item__count">{todayLabel()}</span>
        </button>
      </nav>

      {isRemoteConfigured() && (
        <nav className="sidebar__section">
          <p className="sidebar__label sidebar__section-title">Campus</p>
          <button
            type="button"
            className={`nav-item${view === 'mensa' ? ' nav-item--active' : ''}`}
            onClick={() => onViewChange('mensa')}
          >
            <Icon name="mensa" size={15} />
            <span className="sidebar__label">Mensa</span>
          </button>
          <SidebarMensa onOpen={onOpenMensa} />
        </nav>
      )}

      <div className="sidebar__section sidebar__section--grow">
        <TodayPanel tasks={tasks} courseById={courseById} timetable={timetable} onOpenTask={onOpenTask} onOpenSession={onOpenSession} />
      </div>

      <div className="sidebar__foot">
        <button type="button" className="nav-item" onClick={onOpenSettings}>
          <Icon name="sliders" size={15} />
          <span className="sidebar__label">Settings</span>
        </button>
        {onOpenHistory && (
          <button type="button" className="nav-item" onClick={onOpenHistory}>
            <Icon name="history" size={15} />
            <span className="sidebar__label">History</span>
          </button>
        )}
        <button type="button" className="nav-item" onClick={onOpenSecurity}>
          <Icon name="user" size={15} />
          <span className="sidebar__label">Account</span>
        </button>
      </div>
    </aside>
  );
}
