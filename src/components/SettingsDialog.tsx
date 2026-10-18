import { useMemo, useState, type FormEvent } from 'react';
import { t } from '../i18n';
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

const paneTitle = (pane: Pane) =>
  pane === 'general' ? t('settings.general') : pane === 'global' ? t('settings.globalLinks') : t('settings.tasksPane');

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
      <span className="linkman__nav-label truncate">{label}</span>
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
    <Modal onClose={onClose} label={t('settings.title')} className="modal--wide linkman">
      <aside className="linkman__side">
        <h2 className="linkman__title">{t('settings.title')}</h2>
        <div className="linkman__group">{navItem('general', 'sliders', t('settings.general'))}</div>
        <p className="linkman__group-title">{t('settings.links')}</p>
        <div className="linkman__group">{navItem('global', 'globe', t('settings.globalLinks'), globalCount)}</div>
        <p className="linkman__group-title">{t('settings.semesters')}</p>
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
            placeholder={t('settings.newSemester')}
            aria-label={t('settings.newSemesterName')}
          />
          <button type="submit" className="btn btn--medium" disabled={!newSemesterName.trim()}>
            {t('settings.addSemester')}
          </button>
        </form>
        <p className="linkman__group-title">{t('settings.tools')}</p>
        <div className="linkman__group">{navItem('tasks', 'plus', t('settings.tasksPane'))}</div>
      </aside>

      <section className="linkman__detail">
        <header className="linkman__head">
          {semester ? (
            <div className="linkman__name">
              <input
                className="linkman__semester-title"
                value={semester.name}
                onChange={(e) => props.onRenameSemester(semester.id, e.target.value)}
                aria-label={t('settings.semesterName')}
              />
              {semester.id === activeSemesterId ? (
                <ActivePill />
              ) : (
                <button type="button" className="btn btn--medium" onClick={() => props.onActivateSemester(semester.id)}>
                  {t('settings.makeActive')}
                </button>
              )}
            </div>
          ) : (
            <h2>{paneTitle(pane)}</h2>
          )}
          <CloseButton onClose={onClose} />
        </header>

        {pane === 'general' ? (
          <GeneralPane {...props} />
        ) : pane === 'tasks' ? (
          <TasksPane {...props} />
        ) : pane === 'global' ? (
          <>
            <p className="linkman__hint">{t('settings.globalHint')}</p>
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
      {t('settings.active')}
    </CoursePill>
  );
}
