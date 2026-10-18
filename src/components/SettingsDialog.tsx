import { useMemo, useState, type FormEvent } from 'react';
import Icon, { type IconName } from './Icons';
import CoursePill from './CoursePill';
import Modal, { CloseButton } from './Modal';
import GeneralPane from './settings/GeneralPane';
import { AddLink, LinkList } from './settings/LinkList';
import SemesterPane from './settings/SemesterPane';
import TasksPane from './settings/TasksPane';
import type { SettingsProps } from './settings/props';

/** Sidebar selection: 'general', 'global', 'tasks', or a semester id. */
type Pane = string;

const PANE_TITLES: Record<string, string> = {
  general: 'General',
  global: 'Global links',
  tasks: 'Tasks: import / export',
};

/** iOS-settings-style dialog: a sidebar of sections, grouped lists on the right. */
export default function SettingsDialog(props: SettingsProps) {
  const { semesters, activeSemesterId, links, onClose } = props;
  const [pane, setPane] = useState<Pane>('general');
  const [newSemesterName, setNewSemesterName] = useState('');

  const globalCount = useMemo(() => links.filter((l) => l.semesterId === '').length, [links]);
  const semester = semesters.find((s) => s.id === pane);

  const navItem = (id: Pane, icon: IconName, label: string, count?: number, active = false) => (
    <button
      type="button"
      key={id}
      className={`nav-item${pane === id ? ' nav-item--active' : ''}`}
      onClick={() => setPane(id)}
    >
      <span className={`linkman__nav-icon linkman__nav-icon--${id === 'general' || id === 'global' || id === 'tasks' ? 'import' : 'semester'}`}>
        <Icon name={icon} size={13} />
      </span>
      <span className="linkman__nav-label">{label}</span>
      {active && <ActivePill />}
      {count !== undefined && count > 0 && <span className="nav-item__count">{count}</span>}
    </button>
  );

  const addSemester = (e: FormEvent) => {
    e.preventDefault();
    const name = newSemesterName.trim();
    if (!name) return;
    props.onAddSemester(name);
    setNewSemesterName('');
  };

  return (
    <Modal onClose={onClose} label="Settings" className="modal--wide linkman">
      <aside className="linkman__side">
        <h2 className="linkman__title">Settings</h2>
        <div className="linkman__group">{navItem('general', 'sliders', 'General')}</div>
        <p className="linkman__group-title">Links</p>
        <div className="linkman__group">{navItem('global', 'globe', 'Global links', globalCount)}</div>
        <p className="linkman__group-title">Semesters</p>
        <div className="linkman__group">
          {semesters.map((s) =>
            navItem(s.id, 'book', s.name, undefined, s.id === activeSemesterId)
          )}
        </div>
        <form className="linkman__side-add" onSubmit={addSemester}>
          <input
            className="linkman__input"
            value={newSemesterName}
            onChange={(e) => setNewSemesterName(e.target.value)}
            placeholder="New semester"
            aria-label="New semester name"
          />
          <button type="submit" className="btn btn--medium" disabled={!newSemesterName.trim()}>
            Add
          </button>
        </form>
        <p className="linkman__group-title">Tools</p>
        <div className="linkman__group">{navItem('tasks', 'plus', 'Tasks: import / export')}</div>
      </aside>

      <section className="linkman__detail">
        <header className="linkman__head">
          {semester ? (
            <div className="linkman__name">
              <input
                className="manager__semester-title linkman__semester-title"
                value={semester.name}
                onChange={(e) => props.onRenameSemester(semester.id, e.target.value)}
                aria-label="Semester name"
              />
              {semester.id === activeSemesterId ? (
                <ActivePill />
              ) : (
                <button type="button" className="btn btn--medium" onClick={() => props.onActivateSemester(semester.id)}>
                  Make active
                </button>
              )}
            </div>
          ) : (
            <h2>{PANE_TITLES[pane]}</h2>
          )}
          <CloseButton onClose={onClose} />
        </header>

        {pane === 'general' ? (
          <GeneralPane {...props} />
        ) : pane === 'tasks' ? (
          <TasksPane {...props} />
        ) : pane === 'global' ? (
          <>
            <p className="linkman__hint">
              Available in every semester, e.g. the canteen or the library. Type a name in the search bar to open
              them.
            </p>
            <LinkList
              links={links.filter((l) => l.semesterId === '')}
              courses={[]}
              onUpdate={props.onUpdateLink}
              onRemove={props.onRemoveLink}
            />
            <AddLink semesterId="" courses={[]} onAdd={props.onAddLink} />
          </>
        ) : semester ? (
          <SemesterPane key={semester.id} semester={semester} {...props} />
        ) : null}
      </section>
    </Modal>
  );
}

/** Same tinted pill as a task card's course tag, in the done-green. */
function ActivePill() {
  return (
    <CoursePill color="var(--green)" className="linkman__pill">
      Active
    </CoursePill>
  );
}
