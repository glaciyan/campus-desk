import { locale, t } from '../i18n';
import type { Course, Task, View } from '../types';
import type { MouseEvent, ReactNode } from 'react';
import Icon, { type IconName } from './Icons';
import Logo from './Logo';
import SidebarMensa from './SidebarMensa';
import TodayPanel from './TodayPanel';
import { isRemoteConfigured } from '../lib/remote';
import IconButton from './IconButton';

/** The toggle's shortcut, as shown in tooltips (Workspace listens for it). */
export const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘B' : 'Ctrl+B';

const todayLabel = () =>
  new Date().toLocaleDateString(locale(true), { weekday: 'short', day: 'numeric', month: 'short' });

interface NavItemProps {
  icon: IconName;
  label: string;
  /** Labels show as tooltips in the icon rail only (the open sidebar shows them). */
  rail: boolean;
  active?: boolean;
  onClick: () => void;
  children?: ReactNode;
}

function NavItem({ icon, label, rail, active, onClick, children }: NavItemProps) {
  return (
    <button
      type="button"
      className={`nav-item${active ? ' nav-item--active' : ''}`}
      aria-label={rail ? label : undefined}
      title={rail ? label : undefined}
      onClick={onClick}
    >
      <Icon name={icon} size={15} />
      <span className="sidebar__label">{label}</span>
      {children}
    </button>
  );
}

interface Props {
  /** Shown as the icon rail (collapsed, or forced on narrow screens). */
  collapsed: boolean;
  /** Absent where the rail is forced (narrow screens): nothing to toggle there. */
  onToggleCollapsed?: () => void;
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
  // The rail opens with a click anywhere on its empty part: the chevron is not the only way back.
  const onRailClick = (e: MouseEvent<HTMLElement>) => {
    if (!collapsed || !onToggleCollapsed) return;
    if ((e.target as HTMLElement).closest('button, a, input')) return;
    onToggleCollapsed();
  };
  const rail = collapsed;

  return (
    <aside
      className={`sidebar${collapsed && onToggleCollapsed ? ' sidebar--openable' : ''}`}
      title={collapsed && onToggleCollapsed ? t('sidebar.expand') : undefined}
      onClick={onRailClick}
    >
      <div className="sidebar__head">
        <Logo className="sidebar__logo" />
        <span className="sidebar__label sidebar__brand">Campus Desk</span>
        {onToggleCollapsed && (
          <IconButton
            icon={collapsed ? 'chevrons-right' : 'chevrons-left'}
            label={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
            size={16}
            title={`${collapsed ? t('sidebar.expand') : t('sidebar.collapse')} (${SHORTCUT})`}
            aria-expanded={!collapsed}
            onClick={onToggleCollapsed}
          />
        )}
      </div>

      <nav className="sidebar__section">
        <p className="sidebar__label sidebar__section-title">{t('sidebar.tasks')}</p>
        <NavItem icon="kanban" label={t('view.kanban')} rail={rail} active={view === 'kanban'} onClick={() => onViewChange('kanban')} />
        <NavItem
          icon="calendar-view"
          label={t('view.calendar')}
          rail={rail}
          active={view === 'calendar'}
          onClick={() => onViewChange('calendar')}
        >
          <span className="sidebar__label nav-item__count">{todayLabel()}</span>
        </NavItem>
        <NavItem icon="note" label={t('view.notes')} rail={rail} active={view === 'notes'} onClick={() => onViewChange('notes')} />
      </nav>

      {isRemoteConfigured() && (
        <nav className="sidebar__section">
          <p className="sidebar__label sidebar__section-title">{t('sidebar.campus')}</p>
          <NavItem icon="mensa" label={t('view.mensa')} rail={rail} active={view === 'mensa'} onClick={() => onViewChange('mensa')} />
          <SidebarMensa onOpen={onOpenMensa} />
        </nav>
      )}

      {/* The Agenda has no rail form: in the rail this is empty space, which opens the sidebar. */}
      <div className="sidebar__section sidebar__section--grow">
        {!collapsed && <TodayPanel tasks={tasks} courseById={courseById} onOpenTask={onOpenTask} />}
      </div>

      <div className="sidebar__foot">
        <NavItem icon="sliders" label={t('sidebar.settings')} rail={rail} onClick={onOpenSettings} />
        {onOpenHistory && <NavItem icon="history" label={t('sidebar.history')} rail={rail} onClick={onOpenHistory} />}
        <NavItem icon="user" label={t('sidebar.account')} rail={rail} onClick={onOpenSecurity} />
      </div>
    </aside>
  );
}
