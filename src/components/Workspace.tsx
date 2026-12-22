import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import type { AppData, Course, CoursePatch, NewLink, Note, NotePatch, Status, Task, View } from '../types';
import * as ops from '../lib/dataOps';
import { fireConfettiAtCard } from '../lib/confetti';
import { setMensaChoice } from '../lib/mensa';
import Board from './Board';
import type { ColumnAction } from './Column';
import Sidebar from './Sidebar';
import SidebarHandle from './SidebarHandle';
import { loadSidebarPrefs, NARROW_QUERY, saveSidebarPrefs, useMediaQuery } from '../lib/sidebarPrefs';
import { PHONE_QUERY } from '../lib/phone';
import { dialogOpen } from '../lib/layers';
import TopBar from './TopBar';
// Panes that are not on screen at boot load on demand, keeping the initial
// bundle free of the board-adjacent UI. The lazy chunks load once, then every
// open is instant. Shared pieces (Select, DatePicker, ...) stay in the main
// chunk because SearchBar uses them too.
const PhoneShell = lazy(() => import('./phone/PhoneShell'));
const CalendarView = lazy(() => import('./CalendarView'));
const NotesView = lazy(() => import('./notes/NotesView'));
const MensaView = lazy(() => import('./MensaView'));
const SettingsDialog = lazy(() => import('./SettingsDialog'));
const SecurityDialog = lazy(() => import('./SecurityDialog'));
const HistoryDialog = lazy(() => import('./HistoryDialog'));
const SearchGuide = lazy(() => import('./SearchGuide'));
import type { ChainHead } from '../../shared/protocol';
import type { ParsedTask } from '../lib/importParse';
import { downloadTasks } from '../lib/exportTasks';
import SearchBar from './SearchBar';
import DeleteReasonDialog from './DeleteReasonDialog';
import TaskSheet from './TaskSheet';
import { createTask } from '../lib/tasks';
import { createNote, isEmptyNote, noteLabel } from '../lib/notes';
import type { OpenNote } from './notes/NoteEditor';
import { openSearchWith } from '../search/prefill';
import { commandPill, datePill, pill } from '../search/tokens';
import type { SearchActions } from '../search';
import {
  closeJobs,
  conflictJob,
  type ConflictReason,
  FOCUS_PURPLE,
  focusJob,
  focusState,
  JobAppContext,
  notify,
  notifyTaskCreated,
  notifyUndo,
  openJobs,
  startJob,
  syncJob,
  timerJob,
  timerState,
  useStatusJob,
  type JobApp,
  type SyncState,
  type UndoNotice,
} from '../jobs';
import { applyUndo, diffAppData } from '../lib/sync';
import { inDays } from '../lib/dateParse';
import { wakeAudio } from '../lib/chime';
import { setPalette } from '../lib/useTheme';
import { locale, t } from '../i18n';

const VIEW_LABELS: Record<View, () => string> = {
  kanban: () => t('view.kanban'),
  calendar: () => t('view.calendar'),
  notes: () => t('view.notes'),
  mensa: () => t('view.mensa'),
};

/** “Read ch 5”, “Tutorial 3” and 2 more */
function titles(tasks: Task[]): string {
  const named = tasks.slice(0, 2).map((task) => `“${task.title}”`);
  const rest = tasks.length - named.length;
  return rest > 0
    ? t('workspace.titlesMore', { names: named.join(', '), count: rest })
    : new Intl.ListFormat(locale(), { type: 'conjunction' }).format(named);
}

/** To do's "send to Backlog" takes undated tasks and ones due after this many days. */
const BACKLOG_AFTER_DAYS = 14;

/**
 * Why the server state was not merged automatically:
 * - overlap: both sides edited the same entities
 * - rollback: the server chain does not extend what this device saw
 *   (restored from a backup, wiped, or tampered with)
 * - integrity: server entries failed signature/decryption checks
 */
export interface ConflictInfo {
  reason: ConflictReason;
  head: ChainHead;
  theirs: AppData | null;
}

export interface HistoryRow {
  seq: number;
  createdAt: number;
  description: string;
  verified: boolean;
}

export interface AccountActions {
  username: string;
  /** False for local-only builds (no server account). */
  synced: boolean;
  onLock: () => void;
  onSignOut: () => void;
  onChangePassword: (current: string, next: string) => Promise<void>;
  onDeleteAccount: (password: string) => Promise<void>;
}

export interface HistoryActions {
  load: (before?: number) => Promise<{ rows: HistoryRow[]; more: boolean }>;
  loadVersion: (seq: number) => Promise<AppData>;
}

interface Props {
  data: AppData;
  setData: Dispatch<SetStateAction<AppData | null>>;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  account: AccountActions;
  history: HistoryActions | null;
  onDraggingChange?: (dragging: boolean) => void;
  conflict: ConflictInfo | null;
  onConflictKeepMine: () => void;
  onConflictTakeTheirs: () => void;
  /** Edits the server has not taken yet (shown in the island), or null when in sync. */
  syncTrouble: SyncState | null;
  onRetrySync: () => void;
}

export default function Workspace({
  data,
  setData,
  theme,
  onToggleTheme,
  account,
  history,
  onDraggingChange,
  conflict,
  onConflictKeepMine,
  onConflictTakeTheirs,
  syncTrouble,
  onRetrySync,
}: Props) {
  const update = (fn: (d: AppData) => AppData) => setData((d) => (d === null ? d : fn(d)));

  /**
   * A destructive change: applied at once (no "are you sure"), then the island
   * shows what was done with an Undo button. Undo takes back only what this
   * change touched (lib/sync.ts), so edits made in the meantime stay; `undo`
   * replaces it where later steps can make that wrong.
   */
  const undoable = (fn: (d: AppData) => AppData, notice: Omit<UndoNotice, 'undo'>, undo?: (d: AppData) => AppData) => {
    const after = fn(data);
    if (!diffAppData(after, data)) return;
    update(fn);
    notifyUndo({ ...notice, undo: () => update(undo ?? ((d) => applyUndo(d, data, after))) });
  };

  // Sidebar: a device preference (lib/sidebarPrefs). The width lives on `.app` as `--sidebar-w`,
  // set by SidebarHandle without a render; only collapsing goes through React.
  const appRef = useRef<HTMLDivElement>(null);
  const [initialSidebarWidth] = useState(() => loadSidebarPrefs().width);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => loadSidebarPrefs().collapsed);
  useEffect(() => saveSidebarPrefs({ collapsed: sidebarCollapsed }), [sidebarCollapsed]);
  // Narrow screens always get the icon rail, with nothing to drag or toggle.
  const narrow = useMediaQuery(NARROW_QUERY);
  const sidebarRail = sidebarCollapsed || narrow;
  // Phones get their own layout (components/phone) around the same data, dialogs and search.
  const phone = useMediaQuery(PHONE_QUERY);
  const toggleSidebar = () => setSidebarCollapsed((c) => !c);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'b' && e.key !== 'B') return;
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      // The note editor takes Mod-B for bold (and prevents the default); dialogs keep their keys.
      if (e.defaultPrevented || e.isComposing || dialogOpen() || matchMedia(NARROW_QUERY).matches) return;
      e.preventDefault();
      setSidebarCollapsed((c) => !c);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [view, showView] = useState<View>(phone ? 'calendar' : 'kanban');
  const [openedNote, setOpenedNote] = useState<OpenNote | null>(null);
  const [mensaDate, setMensaDate] = useState<string | null>(null);
  // The task open in the sheet, by id, so the sheet always shows the live task.
  const [sheetTaskId, setSheetTaskId] = useState<string | null>(null);
  const openTask = (t: Task) => setSheetTaskId(t.id);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Background jobs (the search bar's island) belong to the unlocked account; before paint so none flash from another.
  useLayoutEffect(() => {
    openJobs(account.username);
    return closeJobs;
  }, [account.username]);

  const activeSemester = ops.activeSemesterOf(data);
  const activeSemesterCourses = activeSemester?.courses ?? [];
  // A deleted task closes its sheet.
  const sheetTask = data.tasks.find((t) => t.id === sheetTaskId);

  const courseById = useMemo(() => {
    const map = new Map<string, Course>();
    for (const s of data.semesters) for (const c of s.courses) map.set(c.id, c);
    return map;
  }, [data.semesters]);

  const taskCountByCourse = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of data.tasks) map.set(t.courseId, (map.get(t.courseId) ?? 0) + 1);
    return map;
  }, [data.tasks]);

  const semesterTasks = useMemo(() => data.tasks.filter((t) => ops.inSemester(activeSemester, t)), [data.tasks, activeSemester]);

  const links = useMemo(() => data.links ?? [], [data.links]);

  const semesterNotes = useMemo(() => (data.notes ?? []).filter((n) => n.semesterId === activeSemester?.id), [data.notes, activeSemester]);
  const searchNotes = useMemo(() => semesterNotes.filter((n) => n.trashedAt === undefined), [semesterNotes]);

  // --- leaving a note ---
  // From the actions that leave it, not from an effect: StrictMode runs effects twice, which would
  // discard a note that was just created.

  /** The open note with nothing in it, or undefined. */
  const emptyNote = () => {
    const note = (data.notes ?? []).find((n) => n.id === openedNote?.id);
    return note && note.trashedAt === undefined && isEmptyNote(note) ? note : undefined;
  };

  /** A note left without a title or text is discarded, silently. */
  const discardEmptyNote = () => {
    const empty = emptyNote();
    if (!empty) return;
    update((d) => {
      const now = (d.notes ?? []).find((n) => n.id === empty.id);
      return now && isEmptyNote(now) ? ops.removeNotes(d, new Set([now.id])) : d;
    });
  };

  const showNote = (next: OpenNote | null) => {
    if (next?.id !== openedNote?.id) discardEmptyNote();
    setOpenedNote(next);
  };

  /** Switches the view. The open note stays open behind the others, unless it is empty. */
  const setView = (next: View) => {
    if (view === 'notes' && next !== 'notes' && openedNote) {
      // Coming back opens it at the start; only a fresh request jumps to a match.
      showNote(emptyNote() ? null : { id: openedNote.id });
    }
    showView(next);
  };

  /** Locking and signing out leave the note too; committed first, so the save before them has it. */
  const leavingNote = (then: () => void) => () => {
    if (emptyNote()) flushSync(() => showNote(null));
    then();
  };
  const lock = leavingNote(account.onLock);
  const signOut = leavingNote(account.onSignOut);

  // --- task operations ---

  /** "Add task" in a column or on a calendar day: the search bar's `task`, preset to that column or day. */
  const openNewTask = (status: Status, deadline = '') =>
    openSearchWith({
      tokens: [pill(commandPill('task', 'task')), ...(deadline ? [pill(datePill(deadline))] : [])],
      status: status === 'todo' ? undefined : status,
    });

  /** From the search bar, where the new card may be off screen: the island says where it went (unless it is in sight). */
  const createQuickTask = (fields: Pick<Task, 'title' | 'courseId' | 'deadline'> & Partial<Pick<Task, 'status'>>, inSight = false) => {
    const task = createTask(fields);
    update((d) => ops.appendTask(d, task));
    if (!inSight) notifyTaskCreated(task, courseById.get(task.courseId) ?? null, openTask);
  };

  // --- note operations ---

  /** "New note" in the Notes view: the search bar's `note`. */
  const openNewNote = () => openSearchWith({ tokens: [pill(commandPill('note', 'note'))] });

  const openNote = (id: string, find?: string) => {
    showNote({ id, find });
    showView('notes');
  };

  const updateNote = (id: string, patch: NotePatch) => update((d) => ops.patchNote(d, id, patch));

  const trashNote = (note: Note) => {
    // An empty one has nothing to keep.
    if (isEmptyNote(note)) return showNote(null);
    setOpenedNote(null);
    // Undo is a restore, so it can't bring back a note deleted for good or edited since.
    undoable((d) => ops.trashNote(d, note.id), { heading: t('notes.trashed'), message: noteLabel(note) }, (d) => ops.restoreNote(d, note.id));
  };

  const restoreNote = (id: string) => update((d) => ops.restoreNote(d, id));

  const markNoteRelevant = (id: string, on: boolean) => update((d) => ops.setNoteRelevant(d, id, on));

  // No Undo: holding the button is the confirmation.
  const deleteNotes = (ids: string[]) => update((d) => ops.removeNotes(d, new Set(ids)));

  const searchActions: SearchActions = {
    openTask,
    createTask: (fields) => createQuickTask(fields),
    updateTask: (id, patch) => {
      const task = data.tasks.find((t) => t.id === id);
      if (task) saveTask({ ...task, ...patch });
    },
    setView,
    createNote: (fields) => {
      if (!activeSemester) return;
      const note = createNote({ ...fields, semesterId: activeSemester.id });
      showNote({ id: note.id });
      update((d) => ops.addNote(d, note));
      showView('notes');
    },
    openNote,
    toggleTheme: onToggleTheme,
    setPalette,
    toggleSidebar,
    openGuide: () => setGuideOpen(true),
    lock,
    openMensa: (date, mensa) => {
      if (mensa) setMensaChoice(mensa);
      setMensaDate(date);
      setView('mensa');
    },
    // Both run on a key press or click, the moment a browser lets audio start for the chimes later.
    startTimer: (ms, label) => {
      wakeAudio();
      startJob(timerJob, timerState(ms, label));
    },
    startFocus: (taskId, work, pause) => {
      const task = data.tasks.find((t) => t.id === taskId);
      if (!task) return;
      wakeAudio();
      // Focusing on a task means working on it: To do (or Backlog) moves to Doing.
      if (task.status === 'todo' || task.status === 'backlog') saveTask({ ...task, status: 'in_progress' });
      startJob(focusJob, focusState(taskId, work, pause, courseById.get(task.courseId)?.color ?? FOCUS_PURPLE), { replace: true });
    },
  };

  /** The phone's "New note": straight into a blank one. */
  const createBlankNote = () => searchActions.createNote({ title: '', courseId: '' });

  // --- island (src/jobs) ---

  /** What a job's expanded content may read and do. */
  const jobApp: JobApp = {
    tasks: data.tasks,
    courseById,
    openTask,
    updateTask: searchActions.updateTask,
    retrySync: onRetrySync,
    resolveConflict: (keep) => (keep === 'mine' ? onConflictKeepMine() : onConflictTakeTheirs()),
  };

  // Sync trouble and conflicts show in the island for as long as they last. Being offline must be
  // noticed: it announces itself, then waits behind timers.
  useStatusJob(syncJob, syncTrouble, { ephemeral: true, show: 'announce' });
  useStatusJob(conflictJob, conflict && { reason: conflict.reason, canLoadTheirs: conflict.theirs !== null }, { ephemeral: true, show: 'expanded' });

  const importTasks = (tasks: ParsedTask[]) => {
    update((d) => ops.importTasks(d, tasks));
    setSettingsOpen(false);
  };

  // Moves every Done task of the active semester into the Old column.
  const archiveDone = () => {
    const count = semesterTasks.filter((t) => t.status === 'done').length;
    if (count === 0) return;
    const done = new Set(semesterTasks.filter((t) => t.status === 'done').map((t) => t.id));
    undoable((d) => ops.patchTasks(d, done, { status: 'old' }), { icon: 'archive', heading: t('workspace.archived', { count }), message: t('workspace.archivedNote', { semester: activeSemester?.name ?? t('workspace.thisSemester') }) });
  };

  // Deletes every archived (Old) task of the active semester.
  const deleteOldTasks = () => {
    const oldIds = new Set(
      semesterTasks.filter((t) => t.status === 'old').map((t) => t.id)
    );
    if (oldIds.size === 0) return;
    const gone = semesterTasks.filter((t) => oldIds.has(t.id));
    undoable((d) => ops.removeTasks(d, oldIds), {
      heading: t('workspace.deletedArchived', { count: gone.length }),
      message: titles(gone),
      ...(gone.length === 1 && { task: gone[0], course: courseById.get(gone[0].courseId) ?? null }),
    });
  };

  const sortByDeadlineAction = (status: Status): ColumnAction => ({
    id: 'sort-deadline',
    label: t('workspace.sortDeadline'),
    icon: 'sort',
    onRun: () => update((d) => ops.sortColumnByDeadline(d, status)),
  });

  // Declutters To do: undated tasks and ones due more than two weeks out go
  // to the Backlog (active semester, with undo).
  const sendToBacklog = () => {
    const later = inDays(BACKLOG_AFTER_DAYS);
    const ids = new Set(
      semesterTasks
        .filter((t) => t.status === 'todo' && (t.deadline === '' || t.deadline > later))
        .map((t) => t.id)
    );
    if (ids.size === 0) {
      notify({ icon: 'to-backlog', heading: t('workspace.nothingToMove'), message: t('workspace.nothingToMoveNote') });
      return;
    }
    undoable((d) => ops.patchTasks(d, ids, { status: 'backlog' }), {
      icon: 'to-backlog',
      heading: t('workspace.movedToBacklog', { count: ids.size }),
      message: titles(semesterTasks.filter((t) => ids.has(t.id))),
    });
  };

  const columnActions: Partial<Record<Status, ColumnAction[]>> = {
    backlog: [sortByDeadlineAction('backlog')],
    todo: [
      {
        id: 'send-to-backlog',
        label: t('workspace.sendToBacklog'),
        icon: 'to-backlog',
        onRun: sendToBacklog,
      },
      sortByDeadlineAction('todo'),
    ],
    in_progress: [sortByDeadlineAction('in_progress')],
    done: [sortByDeadlineAction('done')],
    old: [
      sortByDeadlineAction('old'),
      {
        id: 'archive-done',
        label: t('workspace.moveDoneHere'),
        icon: 'archive',
        showCollapsed: true,
        onRun: archiveDone,
      },
      { id: 'delete-old', label: t('workspace.deleteArchived'), icon: 'trash', danger: true, onRun: deleteOldTasks },
    ],
  };

  const saveTask = (task: Task) => {
    const prev = data.tasks.find((t) => t.id === task.id);
    update((d) => ops.saveTask(d, task));
    // After the update commits, the card sits where it ends up (the done
    // column); the confetti fires there on the next paint.
    if (task.status === 'done' && prev?.status !== 'done') fireConfettiAtCard(task.id);
  };

  /** The phone's checkbox. One tap is easily a slip, so the island offers Undo. */
  const checkTask = (task: Task) => {
    if (task.status === 'done') return saveTask({ ...task, status: 'todo' });
    undoable((d) => ops.patchTasks(d, new Set([task.id]), { status: 'done' }), { icon: 'check', heading: t('workspace.taskDone'), message: task.title });
    fireConfettiAtCard(task.id);
  };

  // The task whose delete button was held to the end, now being asked why.
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const deletingTask = data.tasks.find((t) => t.id === deletingTaskId);

  // No Undo: holding the button and giving a reason is the confirmation (see DeleteReasonDialog).
  const deleteTask = (id: string) => update((d) => ops.removeTasks(d, new Set([id])));

  const moveTask = (taskId: string, target: Status, overTaskId?: string, insertAfter = false) =>
    update((d) => ops.moveTask(d, taskId, target, overTaskId, insertAfter));

  /** Backlog -> To do: the card goes to the end of To do. */
  const pullTask = (task: Task) => moveTask(task.id, 'todo');

  const moveDeadline = (taskId: string, deadline: string) => update((d) => ops.patchTasks(d, new Set([taskId]), { deadline }));

  const reorderTask = (taskId: string, overTaskId: string) => update((d) => ops.reorderTask(d, taskId, overTaskId));

  // --- link operations ---

  const addLink = (link: NewLink) => update((d) => ops.addLink(d, link));

  const updateLink = (id: string, patch: Partial<NewLink>) => update((d) => ops.updateLink(d, id, patch));

  const removeLink = (id: string) => {
    const link = (data.links ?? []).find((l) => l.id === id);
    undoable((d) => ops.removeLink(d, id), { heading: t('workspace.deletedLink'), message: link?.title || link?.url || '' });
  };

  // --- semester / course operations ---

  const activateSemester = (id: string) => {
    if (id !== data.activeSemesterId) showNote(null);
    update((d) => ops.activateSemester(d, id));
  };

  const addSemester = (name: string) => update((d) => ops.addSemester(d, name));

  const renameSemester = (id: string, name: string) => update((d) => ops.renameSemester(d, id, name));

  const removeSemester = (id: string) => {
    const semester = data.semesters.find((s) => s.id === id);
    if (!semester || data.semesters.length <= 1 || id === data.activeSemesterId) return;
    const courseIds = new Set(semester.courses.map((c) => c.id));
    const affected = data.tasks.filter((t) => courseIds.has(t.courseId)).length;
    const notes = (data.notes ?? []).filter((n) => n.semesterId === id).length;
    const contents = { courses: t('count.courses', { count: semester.courses.length }), tasks: t('count.tasks', { count: affected }) };
    undoable((d) => ops.removeSemester(d, id), {
      heading: t('workspace.deletedSemester', { name: semester.name }),
      message: notes ? t('workspace.semesterContentsNotes', { ...contents, notes: t('count.notes', { count: notes }) }) : t('workspace.semesterContents', contents),
    });
  };

  const addCourse = (semesterId: string, name: string, moodleId: string) => update((d) => ops.addCourse(d, semesterId, name, moodleId));

  const updateCourse = (semesterId: string, courseId: string, patch: CoursePatch) =>
    update((d) => ops.updateCourse(d, semesterId, courseId, patch));

  const removeCourse = (semesterId: string, courseId: string) => {
    const course = data.semesters.find((s) => s.id === semesterId)?.courses.find((c) => c.id === courseId);
    if (!course) return;
    const affected = data.tasks.filter((t) => t.courseId === courseId).length;
    const notes = (data.notes ?? []).filter((n) => n.courseId === courseId && !n.trashedAt).length;
    const tasks = t('count.tasks', { count: affected });
    const kept = t('count.notes', { count: notes });
    undoable((d) => ops.removeCourse(d, semesterId, courseId), {
      heading: t('workspace.deletedCourse', { name: course.name }),
      message: affected
        ? notes
          ? t('workspace.courseTasksNotes', { tasks, notes: kept })
          : t('workspace.courseTasks', { tasks })
        : notes
          ? t('workspace.courseNotes', { notes: kept })
          : t('workspace.courseNoTasks'),
    });
  };

  // --- what the desktop and phone layouts share ---

  const searchBar = (
    <SearchBar
      links={links}
      semesters={data.semesters}
      activeSemesterId={data.activeSemesterId}
      tasks={semesterTasks}
      notes={searchNotes}
      courseById={courseById}
      actions={searchActions}
      app={{ view, theme, sidebarCollapsed: sidebarRail, sidebarToggles: !narrow && !phone }}
      onOpenSettings={() => setSettingsOpen(true)}
      placeholder={phone ? t('search.placeholderPhone') : undefined}
    />
  );

  const notesView = (
    <Suspense fallback={null}>
      <NotesView
        notes={semesterNotes}
        courses={activeSemesterCourses}
        open={openedNote}
        onOpen={openNote}
        onNew={phone ? createBlankNote : openNewNote}
        onChange={updateNote}
        onTrash={trashNote}
        onRestore={restoreNote}
        onRelevant={markNoteRelevant}
        onDelete={deleteNotes}
        onBack={phone ? () => showNote(null) : undefined}
      />
    </Suspense>
  );

  const mensaView = (
    <Suspense fallback={null}>
      <MensaView selected={mensaDate} onSelect={setMensaDate} />
    </Suspense>
  );

  // Closes the topmost open dialog, for the phone's back button.
  const closeDialog = deletingTask
    ? () => setDeletingTaskId(null)
    : sheetTask
      ? () => setSheetTaskId(null)
      : guideOpen
        ? () => setGuideOpen(false)
        : settingsOpen
          ? () => setSettingsOpen(false)
          : securityOpen
            ? () => setSecurityOpen(false)
            : historyOpen
              ? () => setHistoryOpen(false)
              : null;

  return (
    <JobAppContext.Provider value={jobApp}>
      <div
        ref={appRef}
        className={`app${sidebarRail ? ' app--collapsed' : ''}`}
        style={{ '--sidebar-w': `${initialSidebarWidth}px` } as CSSProperties}
      >
        {phone ? (
          <Suspense fallback={null}>
            <PhoneShell
              view={view}
              onViewChange={setView}
              semesterName={activeSemester?.name ?? ''}
              tasks={semesterTasks}
              courses={activeSemesterCourses}
              courseById={courseById}
              search={searchBar}
              notes={notesView}
              mensa={mensaView}
              noteOpen={searchNotes.some((n) => n.id === openedNote?.id)}
              onCloseNote={() => showNote(null)}
              hasNotes={semesterNotes.length > 0}
              onNewNote={createBlankNote}
              onOpenTask={openTask}
              onAddTask={createQuickTask}
              onCheckTask={checkTask}
              onMoveTask={(task, status) => moveTask(task.id, status)}
              theme={theme}
              onToggleTheme={onToggleTheme}
              onLock={lock}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenHistory={history ? () => setHistoryOpen(true) : undefined}
              onOpenSecurity={() => setSecurityOpen(true)}
              closeDialog={closeDialog}
            />
          </Suspense>
        ) : (
          <>
            <Sidebar
              collapsed={sidebarRail}
              onToggleCollapsed={narrow ? undefined : toggleSidebar}
              view={view}
              onViewChange={setView}
              tasks={semesterTasks}
              courseById={courseById}
              onOpenTask={openTask}
              onOpenMensa={searchActions.openMensa}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenSecurity={() => setSecurityOpen(true)}
              onOpenHistory={history ? () => setHistoryOpen(true) : undefined}
            />
            {!narrow && <SidebarHandle appRef={appRef} collapsed={sidebarCollapsed} onCollapsedChange={setSidebarCollapsed} />}
            <div className="app__body">
              <TopBar
                viewLabel={VIEW_LABELS[view]()}
                semesterName={activeSemester?.name ?? ''}
                search={searchBar}
              />
              <main className="app__main">
                {view === 'kanban' ? (
                  <Board
                    tasks={semesterTasks}
                    courseById={courseById}
                    onEdit={openTask}
                    onAddTask={openNewTask}
                    onDraggingChange={onDraggingChange}
                    onMove={moveTask}
                    onReorder={reorderTask}
                    onPull={pullTask}
                    columnActions={columnActions}
                  />
                ) : view === 'notes' ? (
                  notesView
                ) : view === 'mensa' ? (
                  mensaView
                ) : (
                  <Suspense fallback={null}>
                    <CalendarView
                      tasks={semesterTasks}
                      courseById={courseById}
                      onEdit={openTask}
                      onMoveDeadline={moveDeadline}
                      onAddTask={(deadline) => openNewTask('todo', deadline)}
                      onDraggingChange={onDraggingChange}
                    />
                  </Suspense>
                )}
              </main>
            </div>
          </>
        )}

        {sheetTask && (
          <TaskSheet
            key={sheetTask.id}
            task={sheetTask}
            courses={activeSemesterCourses}
            onSave={saveTask}
            onDelete={() => setDeletingTaskId(sheetTask.id)}
            onClose={() => setSheetTaskId(null)}
          />
        )}

        {deletingTask && (
          <DeleteReasonDialog
            task={deletingTask}
            onDelete={() => {
              setDeletingTaskId(null);
              deleteTask(deletingTask.id);
            }}
            onClose={() => setDeletingTaskId(null)}
          />
        )}

        {guideOpen && (
          <Suspense fallback={null}>
            <SearchGuide onClose={() => setGuideOpen(false)} />
          </Suspense>
        )}

        {settingsOpen && (
          <Suspense fallback={null}>
            <SettingsDialog
            semesters={data.semesters}
            activeSemesterId={data.activeSemesterId}
            links={links}
            taskCountByCourse={taskCountByCourse}
            theme={theme}
            onToggleTheme={onToggleTheme}
            onLock={lock}
            courses={activeSemesterCourses}
            onImportTasks={importTasks}
            onExport={() => downloadTasks(data)}
            onClose={() => setSettingsOpen(false)}
            onActivateSemester={activateSemester}
            onAddSemester={addSemester}
            onRenameSemester={renameSemester}
            onRemoveSemester={removeSemester}
            onAddCourse={addCourse}
            onUpdateCourse={updateCourse}
            onRemoveCourse={removeCourse}
            onAddLink={addLink}
            onUpdateLink={updateLink}
            onRemoveLink={removeLink}
          />
          </Suspense>
        )}

        {securityOpen && (
          <Suspense fallback={null}>
            <SecurityDialog account={{ ...account, onLock: lock, onSignOut: signOut }} onClose={() => setSecurityOpen(false)} />
          </Suspense>
        )}

        {historyOpen && history && (
          <Suspense fallback={null}>
            <HistoryDialog
              history={history}
              onClose={() => setHistoryOpen(false)}
              onRestore={(restored) => {
                setHistoryOpen(false);
                undoable(() => restored, { icon: 'history', heading: t('workspace.restored'), message: t('workspace.restoredNote') });
              }}
            />
          </Suspense>
        )}


      </div>
    </JobAppContext.Provider>
  );
}
