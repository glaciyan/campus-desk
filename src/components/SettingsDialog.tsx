import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import type { Course, Holiday, Lecture, LectureKind, LectureSchedule, Link, Semester } from '../types';
import { isMoodleId, linkHref, normalizeUrl } from '../lib/links';
import ColorPicker from './ColorPicker';
import ImportDialog from './ImportDialog';
import { buildImportPrompt } from '../lib/importPrompt';
import type { ParsedTask } from '../lib/importParse';
import Icon, { type IconName } from './Icons';
import Select from './Select';
import VolumeSlider from './VolumeSlider';
import Switch from './Switch';
import { cardSound, getCardSounds, setCardSounds } from '../lib/chime';
import DatePicker from './DatePicker';
import TimeField from './TimeField';
import { uid } from '../seed';
import { inDays } from '../lib/dateParse';
import { isoWeekday, isSingleKind, KIND_LABELS } from '../lib/timetable';

export type NewLink = Omit<Link, 'id'>;
export type CoursePatch = Partial<Pick<Course, 'name' | 'color' | 'moodleId' | 'tags'>>;
export type SemesterPatch = Partial<Pick<Semester, 'start' | 'end' | 'holidays'>>;

interface Props {
  semesters: Semester[];
  activeSemesterId: string;
  links: Link[];
  taskCountByCourse: Map<string, number>;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLock: () => void;
  courses: Course[];
  onImportTasks: (tasks: ParsedTask[]) => void;
  onExport: () => void;
  onClose: () => void;
  onActivateSemester: (id: string) => void;
  onAddSemester: (name: string) => void;
  onRenameSemester: (id: string, name: string) => void;
  onRemoveSemester: (id: string) => void;
  onAddCourse: (semesterId: string, name: string, moodleId: string) => void;
  onUpdateCourse: (semesterId: string, courseId: string, patch: CoursePatch) => void;
  onRemoveCourse: (semesterId: string, courseId: string) => void;
  onAddLink: (link: NewLink) => void;
  onUpdateLink: (id: string, patch: Partial<NewLink>) => void;
  onRemoveLink: (id: string) => void;
  lectures: Lecture[];
  onUpdateSemester: (id: string, patch: SemesterPatch) => void;
  onAddLecture: (semesterId: string, kind: LectureKind) => void;
  onUpdateLecture: (id: string, patch: Partial<Lecture>) => void;
  onRemoveLecture: (id: string) => void;
}

/** Sidebar selection: 'general', 'global', 'tasks', or a semester id. */
type Pane = string;

const NO_COURSE = '';

const PANE_TITLES: Record<string, string> = {
  general: 'General',
  global: 'Global links',
  tasks: 'Tasks: import / export',
};

/** iOS-settings-style dialog: a sidebar of sections, grouped lists on the right. */
export default function SettingsDialog(props: Props) {
  const { semesters, activeSemesterId, links, onClose } = props;
  const [pane, setPane] = useState<Pane>('general');
  const [newSemesterName, setNewSemesterName] = useState('');
  /** Which half of a semester's pane is shown. */
  const [semesterTab, setSemesterTab] = useState<'courses' | 'timetable'>('courses');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className="modal modal--wide linkman" onMouseDown={(e) => e.stopPropagation()}>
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
            <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
              <Icon name="x" size={18} />
            </button>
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
            <>
              <div className="segmented linkman__tabs" role="tablist" aria-label="Semester settings">
                {(['courses', 'timetable'] as const).map((tab) => (
                  <button
                    type="button"
                    key={tab}
                    role="tab"
                    aria-selected={semesterTab === tab}
                    className={`segmented__item${semesterTab === tab ? ' segmented__item--active' : ''}`}
                    onClick={() => setSemesterTab(tab)}
                  >
                    {tab === 'courses' ? 'Courses & links' : 'Timetable'}
                  </button>
                ))}
              </div>
              {semesterTab === 'courses' ? (
                <SemesterPane key={semester.id} semester={semester} {...props} />
              ) : (
                <TimetablePane key={semester.id} semester={semester} {...props} />
              )}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}

/** Same tinted pill as a task card's course tag, in the done-green. */
function ActivePill() {
  return (
    <span className="card__course linkman__pill" style={{ '--course-color': 'var(--green)' } as CSSProperties}>
      Active
    </span>
  );
}

function SemesterPane(props: Props & { semester: Semester }) {
  const { semester, activeSemesterId, links, taskCountByCourse } = props;
  const isActive = semester.id === activeSemesterId;
  return (
    <>
      <p className="linkman__group-title">Courses</p>
      <ul className="linkman__list">
        {semester.courses.map((c) => {
          const idInvalid = !!c.moodleId && !isMoodleId(c.moodleId);
          return (
            <li key={c.id} className="linkman__row">
              <div className="linkman__row-top">
                <ColorPicker
                  color={c.color}
                  onChange={(color) => props.onUpdateCourse(semester.id, c.id, { color })}
                />
                <input
                  className="linkman__input linkman__input--course"
                  style={{ '--course-color': c.color } as CSSProperties}
                  value={c.name}
                  onChange={(e) => props.onUpdateCourse(semester.id, c.id, { name: e.target.value })}
                  aria-label="Course name"
                />
                <span className="manager__course-count">{taskCountByCourse.get(c.id) ?? 0} tasks</span>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger"
                  onClick={() => props.onRemoveCourse(semester.id, c.id)}
                  aria-label="Remove course"
                >
                  <Icon name="trash" size={13} />
                </button>
              </div>
              <div className="linkman__row-bottom">
                <input
                  className={`linkman__input linkman__input--mono${idInvalid ? ' linkman__input--invalid' : ''}`}
                  value={c.moodleId ?? ''}
                  placeholder="Moodle id"
                  inputMode="numeric"
                  onChange={(e) => props.onUpdateCourse(semester.id, c.id, { moodleId: e.target.value })}
                  aria-label="Moodle id"
                />
                <input
                  className="linkman__input linkman__input--tags"
                  value={c.tags ?? ''}
                  placeholder="tags, aliases"
                  onChange={(e) => props.onUpdateCourse(semester.id, c.id, { tags: e.target.value })}
                  aria-label="Tags"
                />
              </div>
            </li>
          );
        })}
        {semester.courses.length === 0 && <li className="linkman__empty">No courses yet in this semester.</li>}
      </ul>
      <AddCourse onAdd={(name, moodleId) => props.onAddCourse(semester.id, name, moodleId)} />

      <p className="linkman__group-title">Links</p>
      <LinkList
        links={links.filter((l) => l.semesterId === semester.id)}
        courses={semester.courses}
        onUpdate={props.onUpdateLink}
        onRemove={props.onRemoveLink}
      />
      <AddLink semesterId={semester.id} courses={semester.courses} onAdd={props.onAddLink} />

      <button
        type="button"
        className="btn btn--danger-solid linkman__delete"
        onClick={() => props.onRemoveSemester(semester.id)}
        disabled={props.semesters.length <= 1 || isActive}
      >
        <Icon name="trash" size={15} />
        Delete semester
      </button>
      {(props.semesters.length <= 1 || isActive) && (
        <p className="linkman__hint linkman__delete-hint">
          {isActive ? 'Make another semester active to delete this one.' : 'The last semester cannot be deleted.'}
        </p>
      )}
    </>
  );
}

function courseOptions(courses: Course[]) {
  return [
    { value: NO_COURSE, label: 'No course' },
    ...courses.map((c) => ({ value: c.id, label: c.name, color: c.color })),
  ];
}

function LinkList({
  links,
  courses,
  onUpdate,
  onRemove,
}: {
  links: Link[];
  courses: Course[];
  onUpdate: Props['onUpdateLink'];
  onRemove: Props['onRemoveLink'];
}) {
  return (
    <ul className="linkman__list">
      {links.map((l) => (
        <li key={l.id} className="linkman__row">
          <div className="linkman__row-top">
            <input
              className="linkman__input linkman__input--title"
              value={l.title}
              placeholder="Title"
              onChange={(e) => onUpdate(l.id, { title: e.target.value })}
              aria-label="Title"
            />
            {courses.length > 0 && (
              <Select
                compact
                value={l.courseId}
                options={courseOptions(courses)}
                onChange={(courseId) => onUpdate(l.id, { courseId })}
              />
            )}
            <button
              type="button"
              className="icon-btn icon-btn--danger"
              onClick={() => onRemove(l.id)}
              aria-label="Remove link"
            >
              <Icon name="trash" size={13} />
            </button>
          </div>
          <div className="linkman__row-bottom">
            <input
              className={`linkman__input linkman__input--mono${linkHref(l) ? '' : ' linkman__input--invalid'}`}
              value={l.url}
              placeholder="https://…"
              inputMode="url"
              onChange={(e) => onUpdate(l.id, { url: e.target.value })}
              aria-label="URL"
            />
            <input
              className="linkman__input linkman__input--tags"
              value={l.tags}
              placeholder="tags, aliases"
              onChange={(e) => onUpdate(l.id, { tags: e.target.value })}
              aria-label="Tags"
            />
          </div>
        </li>
      ))}
      {links.length === 0 && <li className="linkman__empty">No links yet.</li>}
    </ul>
  );
}

function AddCourse({ onAdd }: { onAdd: (name: string, moodleId: string) => void }) {
  const [name, setName] = useState('');
  const [moodleId, setMoodleId] = useState('');
  const idInvalid = moodleId.trim() !== '' && !isMoodleId(moodleId);
  const canAdd = name.trim() !== '' && !idInvalid;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canAdd) return;
    onAdd(name.trim(), moodleId.trim());
    setName('');
    setMoodleId('');
  };

  return (
    <form className="linkman__add" onSubmit={submit}>
      <div className="linkman__add-card">
        <div className="linkman__add-fields">
          <input
            className="linkman__input"
            value={name}
            placeholder="New course name"
            onChange={(e) => setName(e.target.value)}
            aria-label="New course name"
          />
          <input
            className={`linkman__input linkman__input--mono${idInvalid ? ' linkman__input--invalid' : ''}`}
            value={moodleId}
            placeholder="Moodle id (optional)"
            inputMode="numeric"
            onChange={(e) => setMoodleId(e.target.value)}
            aria-label="Moodle id"
          />
          <button type="submit" className="btn btn--primary" disabled={!canAdd}>
            <Icon name="plus" size={14} />
            Add
          </button>
        </div>
      </div>
    </form>
  );
}

function AddLink({
  semesterId,
  courses,
  onAdd,
}: {
  semesterId: string;
  courses: Course[];
  onAdd: Props['onAddLink'];
}) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [courseId, setCourseId] = useState(NO_COURSE);

  const course = courses.find((c) => c.id === courseId);
  const validUrl = !!normalizeUrl(url);
  const canAdd = validUrl && (title.trim() !== '' || !!course);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canAdd) return;
    onAdd({ title: title.trim(), url: url.trim(), semesterId, courseId, tags: '' });
    setTitle('');
    setUrl('');
  };

  return (
    <form className="linkman__add" onSubmit={submit}>
      <div className="linkman__add-card">
        <div className="linkman__add-fields">
          <input
            className="linkman__input"
            value={title}
            placeholder={course ? course.name : 'Link title'}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Link title"
          />
          <input
            className={`linkman__input linkman__input--mono${url && !validUrl ? ' linkman__input--invalid' : ''}`}
            value={url}
            placeholder="https://…"
            inputMode="url"
            onChange={(e) => setUrl(e.target.value)}
            aria-label="URL"
          />
          {courses.length > 0 && (
            <Select compact value={courseId} options={courseOptions(courses)} onChange={setCourseId} />
          )}
          <button type="submit" className="btn btn--primary" disabled={!canAdd}>
            <Icon name="plus" size={14} />
            Add
          </button>
        </div>
      </div>
    </form>
  );
}

function TasksPane(props: Props) {
  return (
    <>
      <p className="linkman__group-title">Import tasks</p>
      <ul className="linkman__list linkman__list--spaced-below">
        <li className="linkman__row linkman__row--action">
          <span>
            Prompt for an AI agent
            <small>Explains the format and lists your current semester and courses</small>
          </span>
          <CopyPromptButton semesters={props.semesters} activeSemesterId={props.activeSemesterId} />
        </li>
      </ul>
      <ImportDialog courses={props.courses} onImport={props.onImportTasks} />
      <p className="linkman__group-title">Export tasks</p>
      <ul className="linkman__list">
        <li className="linkman__row linkman__row--action">
          <span>
            Export all tasks
            <small>Download every task as text you can import again</small>
          </span>
          <button type="button" className="btn btn--medium" onClick={props.onExport}>
            Export
          </button>
        </li>
      </ul>
    </>
  );
}

function CopyPromptButton({ semesters, activeSemesterId }: Pick<Props, 'semesters' | 'activeSemesterId'>) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard
      ?.writeText(buildImportPrompt(semesters, activeSemesterId))
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  };
  return (
    <button type="button" className="btn btn--medium" onClick={copy}>
      {copied ? 'Copied' : 'Copy prompt'}
    </button>
  );
}

function CardSoundsSwitch() {
  const [on, set] = useState(getCardSounds);
  return (
    <Switch
      checked={on}
      label="Card sounds"
      onChange={(next) => {
        set(next);
        setCardSounds(next);
        if (!next) return;
        // Turning them on plays what they sound like: a pick-up, then the drop.
        cardSound('pick', true);
        setTimeout(() => cardSound('drop', true), 400);
      }}
    />
  );
}

function GeneralPane({ theme, onToggleTheme, onLock }: Props) {
  return (
    <>
      <p className="linkman__group-title">Appearance</p>
      <ul className="linkman__list">
        <li className="linkman__row linkman__row--action">
          <span>Theme</span>
          <button type="button" className="btn btn--medium" onClick={onToggleTheme}>
            <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={13} />
            {theme === 'dark' ? 'Dark' : 'Light'}
          </button>
        </li>
      </ul>

      <p className="linkman__group-title">Sound</p>
      <ul className="linkman__list">
        <li className="linkman__row linkman__row--action">
          <span>
            Volume
            <small>Chimes and card sounds, on this device</small>
          </span>
          <VolumeSlider />
        </li>
        <li className="linkman__row linkman__row--action">
          <span>
            Card sounds
            <small>A low tap as you pick up and drop a card</small>
          </span>
          <CardSoundsSwitch />
        </li>
      </ul>

      <p className="linkman__group-title">Security</p>
      <ul className="linkman__list">
        <li className="linkman__row linkman__row--action">
          <span>
            Lock
            <small>Clear the vault key from this device; your password is needed next time</small>
          </span>
          <button type="button" className="btn btn--medium" onClick={onLock}>
            <Icon name="lock" size={13} />
            Lock now
          </button>
        </li>
      </ul>
    </>
  );
}

const WEEKDAY_OPTIONS = Array.from({ length: 7 }, (_, i) => ({
  value: String(i + 1),
  label: new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'long' }),
}));

const SCHEDULE_OPTIONS = [
  { value: 'weekly-1', label: 'Weekly' },
  { value: 'weekly-2', label: 'Every 2 weeks' },
  { value: 'dates', label: 'On dates' },
];

const kindOptions = (kinds: LectureKind[]) => kinds.map((k) => ({ value: k, label: KIND_LABELS[k] }));

const scheduleValue = (s: LectureSchedule) => (s.type === 'dates' ? 'dates' : `weekly-${s.everyWeeks}`);

/** A semester's timetable: lecture period, holidays, weekly slots, exams and events. */
function TimetablePane(props: Props & { semester: Semester }) {
  const { semester, lectures, onUpdateSemester, onAddLecture, onUpdateLecture, onRemoveLecture } = props;
  const own = lectures.filter((l) => l.semesterId === semester.id);
  const recurring = own.filter((l) => !isSingleKind(l.kind));
  const single = own.filter((l) => isSingleKind(l.kind));
  const holidays = semester.holidays ?? [];
  const noCourses = semester.courses.length === 0;

  const setHoliday = (id: string, patch: Partial<Holiday>) =>
    onUpdateSemester(semester.id, {
      holidays: holidays.map((h) => {
        if (h.id !== id) return h;
        const next = { ...h, ...patch };
        // A range never ends before it starts.
        if (patch.start && (!next.end || next.end < patch.start)) next.end = patch.start;
        if (patch.end && next.start > patch.end) next.start = patch.end;
        return next;
      }),
    });

  const setSchedule = (l: Lecture, value: string) => {
    if (value === scheduleValue(l.schedule)) return;
    if (value === 'dates') {
      onUpdateLecture(l.id, { schedule: { type: 'dates', dates: l.schedule.type === 'weekly' ? [] : l.schedule.dates } });
      return;
    }
    const everyWeeks = value === 'weekly-2' ? 2 : 1;
    if (l.schedule.type === 'weekly') {
      onUpdateLecture(l.id, { schedule: { ...l.schedule, everyWeeks } });
    } else {
      const from = l.schedule.dates[0] || semester.start || inDays(0);
      onUpdateLecture(l.id, { schedule: { type: 'weekly', weekday: isoWeekday(from), everyWeeks, from } });
    }
  };

  const times = (l: Lecture) => (
    <span className="timetable__times">
      <TimeField value={l.start} label="Start" onChange={(start) => onUpdateLecture(l.id, { start })} />
      <span className="session-pop__dash">–</span>
      <TimeField value={l.end} label="End" onChange={(end) => onUpdateLecture(l.id, { end })} />
    </span>
  );

  const remove = (l: Lecture) => (
    <button type="button" className="icon-btn icon-btn--danger" onClick={() => onRemoveLecture(l.id)} aria-label="Remove">
      <Icon name="trash" size={13} />
    </button>
  );

  return (
    <>
      <p className="linkman__group-title">Lecture period</p>
      <ul className="linkman__list">
        <li className="linkman__row linkman__row--action">
          <span>
            Lectures run
            <small>Weekly sessions end with it unless they say otherwise</small>
          </span>
          <span className="timetable__range">
            <DatePicker value={semester.start ?? ''} placeholder="First day" onChange={(start) => onUpdateSemester(semester.id, { start: start || undefined })} />
            <DatePicker value={semester.end ?? ''} placeholder="Last day" onChange={(end) => onUpdateSemester(semester.id, { end: end || undefined })} />
          </span>
        </li>
      </ul>

      <p className="linkman__group-title">Holidays</p>
      <p className="linkman__hint">No session shows on these days.</p>
      <ul className="linkman__list">
        {holidays.map((h) => (
          <li key={h.id} className="linkman__row">
            <div className="linkman__row-top timetable__row">
              <input
                className="linkman__input linkman__input--title"
                value={h.name}
                placeholder="Name, e.g. Christmas break"
                onChange={(e) => setHoliday(h.id, { name: e.target.value })}
                aria-label="Holiday name"
              />
              <DatePicker value={h.start} placeholder="From" clearable={false} onChange={(start) => start && setHoliday(h.id, { start })} />
              <DatePicker value={h.end} placeholder="Until" clearable={false} onChange={(end) => end && setHoliday(h.id, { end })} />
              <button
                type="button"
                className="icon-btn icon-btn--danger"
                onClick={() => onUpdateSemester(semester.id, { holidays: holidays.filter((x) => x.id !== h.id) })}
                aria-label="Remove holiday"
              >
                <Icon name="trash" size={13} />
              </button>
            </div>
          </li>
        ))}
        {holidays.length === 0 && <li className="linkman__empty">No holidays.</li>}
      </ul>
      <div className="timetable__adds">
        <button
          type="button"
          className="btn btn--medium"
          onClick={() => {
            const day = inDays(0);
            onUpdateSemester(semester.id, { holidays: [...holidays, { id: uid('hol'), name: '', start: day, end: day }] });
          }}
        >
          <Icon name="plus" size={14} />
          Add holiday
        </button>
      </div>

      <p className="linkman__group-title">Lectures and labs</p>
      {noCourses && <p className="linkman__hint">Add a course first: sessions belong to a course.</p>}
      <ul className="linkman__list">
        {recurring.map((l) => {
          const s = l.schedule;
          return (
            <li key={l.id} className="linkman__row">
              <div className="linkman__row-top timetable__row">
                <Select
                  compact
                  value={l.courseId}
                  options={semester.courses.map((c) => ({ value: c.id, label: c.name, color: c.color }))}
                  onChange={(courseId) => onUpdateLecture(l.id, { courseId })}
                />
                <Select compact value={l.kind} options={kindOptions(['lecture', 'lab'])} onChange={(kind) => onUpdateLecture(l.id, { kind: kind as LectureKind })} />
                <input
                  className="linkman__input timetable__room"
                  value={l.room}
                  placeholder="Room"
                  onChange={(e) => onUpdateLecture(l.id, { room: e.target.value })}
                  aria-label="Room"
                />
                {remove(l)}
              </div>
              <div className="linkman__row-bottom timetable__row">
                {times(l)}
                <Select compact value={scheduleValue(s)} options={SCHEDULE_OPTIONS} onChange={(v) => setSchedule(l, v)} />
                {s.type === 'weekly' ? (
                  <>
                    <Select
                      compact
                      value={String(s.weekday)}
                      options={WEEKDAY_OPTIONS}
                      onChange={(v) => onUpdateLecture(l.id, { schedule: { ...s, weekday: Number(v) as typeof s.weekday } })}
                    />
                    <DatePicker value={s.from} placeholder="From" clearable={false} onChange={(from) => from && onUpdateLecture(l.id, { schedule: { ...s, from } })} />
                    <DatePicker
                      value={s.until ?? ''}
                      placeholder={semester.end ? 'Until semester end' : 'Until'}
                      onChange={(until) => onUpdateLecture(l.id, { schedule: { ...s, until: until || undefined } })}
                    />
                  </>
                ) : (
                  <span className="timetable__dates">
                    {s.dates.map((d) => (
                      <span key={d} className="timetable__date">
                        {new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                        <button
                          type="button"
                          onClick={() => onUpdateLecture(l.id, { schedule: { type: 'dates', dates: s.dates.filter((x) => x !== d) } })}
                          aria-label={`Remove ${d}`}
                        >
                          <Icon name="x" size={11} />
                        </button>
                      </span>
                    ))}
                    <DatePicker
                      value=""
                      placeholder="Add date"
                      onChange={(d) => d && !s.dates.includes(d) && onUpdateLecture(l.id, { schedule: { type: 'dates', dates: [...s.dates, d].sort() } })}
                    />
                  </span>
                )}
              </div>
            </li>
          );
        })}
        {recurring.length === 0 && <li className="linkman__empty">No lectures or labs yet.</li>}
      </ul>
      <div className="timetable__adds">
        <button type="button" className="btn btn--medium" disabled={noCourses} onClick={() => onAddLecture(semester.id, 'lecture')}>
          <Icon name="plus" size={14} />
          Add lecture
        </button>
        <button type="button" className="btn btn--medium" disabled={noCourses} onClick={() => onAddLecture(semester.id, 'lab')}>
          <Icon name="plus" size={14} />
          Add lab
        </button>
      </div>

      <p className="linkman__group-title">Exams and events</p>
      <p className="linkman__hint">Single dates, also after the lecture period. You can add them from the calendar too.</p>
      <ul className="linkman__list">
        {single.map((l) => {
          const date = l.schedule.type === 'dates' ? l.schedule.dates[0] ?? '' : '';
          return (
            <li key={l.id} className="linkman__row">
              <div className="linkman__row-top timetable__row">
                <Select compact value={l.kind} options={kindOptions(['exam', 'event'])} onChange={(kind) => onUpdateLecture(l.id, { kind: kind as LectureKind })} />
                <Select
                  compact
                  value={l.courseId}
                  options={courseOptions(semester.courses)}
                  onChange={(courseId) => onUpdateLecture(l.id, { courseId })}
                />
                <input
                  className="linkman__input linkman__input--title"
                  value={l.title ?? ''}
                  placeholder={semester.courses.find((c) => c.id === l.courseId)?.name ?? 'Title'}
                  onChange={(e) => onUpdateLecture(l.id, { title: e.target.value || undefined })}
                  aria-label="Title"
                />
                {remove(l)}
              </div>
              <div className="linkman__row-bottom timetable__row">
                <DatePicker value={date} clearable={false} onChange={(d) => d && onUpdateLecture(l.id, { schedule: { type: 'dates', dates: [d] } })} />
                {times(l)}
                <input
                  className="linkman__input timetable__room"
                  value={l.room}
                  placeholder="Room"
                  onChange={(e) => onUpdateLecture(l.id, { room: e.target.value })}
                  aria-label="Room"
                />
              </div>
            </li>
          );
        })}
        {single.length === 0 && <li className="linkman__empty">No exams or events yet.</li>}
      </ul>
      <div className="timetable__adds">
        <button type="button" className="btn btn--medium" onClick={() => onAddLecture(semester.id, 'exam')}>
          <Icon name="plus" size={14} />
          Add exam
        </button>
        <button type="button" className="btn btn--medium" onClick={() => onAddLecture(semester.id, 'event')}>
          <Icon name="plus" size={14} />
          Add event
        </button>
      </div>
    </>
  );
}
