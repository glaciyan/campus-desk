import type { Course, View } from '../types';
import Icon from './Icons';
import Logo from './Logo';
import { isRemoteConfigured } from '../lib/remote';

interface Props {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  view: View;
  onViewChange: (view: View) => void;
  courses: Course[];
  courseFilter: string;
  taskCountByCourse: Map<string, number>;
  onCourseFilterChange: (courseId: string) => void;
  onOpenSettings: () => void;
  onOpenSecurity: () => void;
  onOpenHistory?: () => void;
}

export default function Sidebar({
  collapsed,
  onToggleCollapsed,
  view,
  onViewChange,
  courses,
  courseFilter,
  taskCountByCourse,
  onCourseFilterChange,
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
          className={`nav-item${view === 'table' ? ' nav-item--active' : ''}`}
          onClick={() => onViewChange('table')}
        >
          <Icon name="table" size={15} />
          <span className="sidebar__label">Table</span>
        </button>
        <button
          type="button"
          className={`nav-item${view === 'calendar' ? ' nav-item--active' : ''}`}
          onClick={() => onViewChange('calendar')}
        >
          <Icon name="calendar-view" size={15} />
          <span className="sidebar__label">Calendar</span>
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
        </nav>
      )}

      <div className="sidebar__section sidebar__section--grow">
        <p className="sidebar__label sidebar__section-title">Courses</p>
        <button
          type="button"
          className={`nav-item${courseFilter === 'all' ? ' nav-item--active' : ''}`}
          onClick={() => onCourseFilterChange('all')}
        >
          <span className="nav-item__dot nav-item__dot--all" />
          <span className="sidebar__label">All courses</span>
        </button>
        {courses.map((c) => (
          <button
            type="button"
            key={c.id}
            className={`nav-item${courseFilter === c.id ? ' nav-item--active' : ''}`}
            onClick={() => onCourseFilterChange(c.id)}
          >
            <span className="nav-item__dot" style={{ background: c.color }} />
            <span className="sidebar__label">{c.name}</span>
            <span className="sidebar__label nav-item__count">
              {taskCountByCourse.get(c.id) ?? 0}
            </span>
          </button>
        ))}
        {courses.length === 0 && <p className="sidebar__label sidebar__empty">No courses yet.</p>}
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
