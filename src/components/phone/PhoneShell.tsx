import { useMemo, useState, type ReactNode } from 'react';
import { locale, registerMessages, t } from '../../i18n';
import phoneMessages from '../../i18n/messages/phone';
import { agendaGroups } from '../../lib/agenda';
import { cx } from '../../lib/cx';
import { startOfToday } from '../../lib/dates';
import { useBackToClose, useVisibleHeight } from '../../lib/phone';
import { isRemoteConfigured } from '../../lib/remote';
import { STATUS_LABELS, statusColor, type Course, type Status, type Task, type View } from '../../types';
import Dot from '../Dot';
import Icon, { type IconName } from '../Icons';
import IconButton from '../IconButton';
import Modal, { ModalHead } from '../Modal';
import AddTask from './AddTask';
import PhoneTask from './PhoneTask';

registerMessages(phoneMessages);

/** To do first: it is the list opened most. The board's order starts with the Backlog. */
const LISTS: Status[] = ['todo', 'in_progress', 'backlog', 'done', 'old'];

interface MoreItem {
  icon: IconName;
  label: string;
  onClick: () => void;
}

interface Props {
  /** The desktop's views: the calendar is the Agenda here, the board the Tasks lists. */
  view: View;
  onViewChange: (view: View) => void;
  semesterName: string;
  /** Tasks of the active semester, in board order. */
  tasks: Task[];
  courses: Course[];
  courseById: Map<string, Course>;
  search: ReactNode;
  notes: ReactNode;
  mensa: ReactNode;
  /** A note is open: the Notes tab shows it instead of the list. */
  noteOpen: boolean;
  onCloseNote: () => void;
  hasNotes: boolean;
  onNewNote: () => void;
  onOpenTask: (task: Task) => void;
  /** `inSight`: the list on screen shows the new task. */
  onAddTask: (task: Pick<Task, 'title' | 'courseId' | 'deadline' | 'status'>, inSight: boolean) => void;
  onCheckTask: (task: Task) => void;
  onMoveTask: (task: Task, status: Status) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLock: () => void;
  onOpenSettings: () => void;
  onOpenHistory?: () => void;
  onOpenSecurity: () => void;
  /** Closes the topmost dialog of the app; null when none is open. */
  closeDialog: (() => void) | null;
}

/**
 * The app on a phone: one list at a time, tabs at the bottom, a + for what
 * you add most. Data, dialogs, search and the island are the desktop's
 * (Workspace passes them in); dragging, bulk column actions and the month
 * grid are left to it.
 */
export default function PhoneShell(props: Props) {
  const { view, onViewChange, tasks, courseById, noteOpen } = props;
  const [sheet, setSheet] = useState<'add' | 'more' | null>(null);
  const [list, setList] = useState<Status>('todo');
  useVisibleHeight();
  useBackToClose(props.closeDialog ?? (sheet ? () => setSheet(null) : view === 'notes' && noteOpen ? props.onCloseNote : null));

  const tab = (id: View, icon: IconName, label: string) => (
    <button
      type="button"
      className="ptab"
      aria-current={view === id ? 'page' : undefined}
      onClick={() => {
        // The tab you are on leads back to its list.
        if (id === 'notes' && view === 'notes' && noteOpen) props.onCloseNote();
        else onViewChange(id);
      }}
    >
      <Icon name={icon} size={21} />
      <span>{label}</span>
    </button>
  );

  const row = (task: Task) => (
    <PhoneTask key={task.id} task={task} course={courseById.get(task.courseId)} onOpen={props.onOpenTask} onCheck={props.onCheckTask} onMove={props.onMoveTask} />
  );

  // A status this build does not know shows in To do, as on the board.
  const inList = (status: Status) => tasks.filter((task) => task.status === status || (status === 'todo' && !LISTS.includes(task.status)));

  // A new task goes to the list on screen, but nothing starts out finished.
  const addTo = view === 'kanban' && list !== 'done' && list !== 'old' ? list : 'todo';
  const canAdd = view === 'kanban' || view === 'calendar' || (view === 'notes' && !noteOpen);

  return (
    <div className="phone">
      <header className="topbar phone__top">{props.search}</header>

      <main className="app__main phone__main" key={view}>
        {view === 'calendar' ? (
          <Agenda tasks={tasks} semesterName={props.semesterName} row={row} />
        ) : view === 'kanban' ? (
          <>
            <div className="pchips phone__lists" role="group" aria-label={t('phone.statuses')}>
              {LISTS.map((status) => (
                <button key={status} type="button" className={cx('pchip', status === list && 'pchip--on')} aria-pressed={status === list} onClick={() => setList(status)}>
                  <Dot size="sm" color={statusColor(status)} />
                  {STATUS_LABELS[status]}
                  <span className="pchip__count">{inList(status).length}</span>
                </button>
              ))}
            </div>
            {inList(list).length > 0 ? <ul className="ptasks">{inList(list).map(row)}</ul> : <p className="phone__empty">{t('phone.emptyList')}</p>}
          </>
        ) : view === 'notes' ? (
          <>
            {props.notes}
            {!props.hasNotes && <p className="phone__empty phone__empty--notes">{t('phone.noNotes')}</p>}
          </>
        ) : (
          props.mensa
        )}
      </main>

      {canAdd && (
        <IconButton
          icon="plus"
          size={26}
          className="phone__add"
          label={view === 'notes' ? t('notes.new') : t('phone.newTask')}
          onClick={() => (view === 'notes' ? props.onNewNote() : setSheet('add'))}
        />
      )}

      <nav className="phone__tabs" aria-label={t('phone.nav')}>
        {tab('calendar', 'calendar-view', t('phone.agenda'))}
        {tab('kanban', 'checklist', t('phone.tasks'))}
        {tab('notes', 'note', t('view.notes'))}
        {isRemoteConfigured() && tab('mensa', 'mensa', t('view.mensa'))}
        <button type="button" className="ptab" aria-haspopup="dialog" onClick={() => setSheet('more')}>
          <Icon name="sliders" size={21} />
          <span>{t('phone.more')}</span>
        </button>
      </nav>

      {sheet === 'add' && (
        <AddTask
          courses={props.courses}
          status={addTo}
          onAdd={(task) => props.onAddTask(task, view === 'kanban' ? addTo === list : task.deadline !== '')}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'more' && <More {...props} onClose={() => setSheet(null)} />}
    </div>
  );
}

function Agenda({ tasks, semesterName, row }: { tasks: Task[]; semesterName: string; row: (task: Task) => ReactNode }) {
  const groups = useMemo(() => agendaGroups(tasks), [tasks]);
  return (
    <>
      <div className="phone__title">
        <h1>{startOfToday().toLocaleDateString(locale(true), { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        <p>{semesterName}</p>
      </div>
      {groups.map((group) => (
        <section key={group.key} className="phone__group" data-group={group.key}>
          <h2>{t(`phone.${group.key}`)}</h2>
          <ul className="ptasks">{group.tasks.map(row)}</ul>
        </section>
      ))}
      {groups.length === 0 && (
        <div className="phone__empty">
          <strong>{t('phone.clear')}</strong>
          <p>{t('phone.clearHint')}</p>
        </div>
      )}
    </>
  );
}

function More({ theme, onToggleTheme, onLock, onOpenSettings, onOpenHistory, onOpenSecurity, onClose }: Props & { onClose: () => void }) {
  const items: MoreItem[] = [
    { icon: theme === 'dark' ? 'sun' : 'moon', label: t(theme === 'dark' ? 'phone.light' : 'phone.dark'), onClick: onToggleTheme },
    { icon: 'sliders', label: t('sidebar.settings'), onClick: onOpenSettings },
    ...(onOpenHistory ? [{ icon: 'history', label: t('sidebar.history'), onClick: onOpenHistory } as const] : []),
    { icon: 'user', label: t('sidebar.account'), onClick: onOpenSecurity },
    { icon: 'lock', label: t('phone.lock'), onClick: onLock },
  ];
  return (
    <Modal onClose={onClose} label={t('phone.more')} className="pmore">
      <ModalHead title={t('phone.more')} onClose={onClose} />
      {items.map((item) => (
        <button
          key={item.icon}
          type="button"
          className="pmore__item"
          onClick={() => {
            onClose();
            item.onClick();
          }}
        >
          <Icon name={item.icon} size={19} />
          {item.label}
        </button>
      ))}
    </Modal>
  );
}
