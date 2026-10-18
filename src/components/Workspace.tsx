import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { AppData, Course, Lecture, LectureKind, Semester, Status, Task, View } from '../types';
import { nextCourseColor, uid } from '../seed';
import { fireConfettiAtCard } from '../lib/confetti';
import Board from './Board';
import type { ColumnAction } from './Column';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
// Panes that are not on screen at boot load on demand, keeping the initial
// bundle free of the board-adjacent UI. The lazy chunks load once, then every
// open is instant. Shared pieces (Select, DatePicker, ...) stay in the main
// chunk because SearchBar uses them too.
const CalendarView = lazy(() => import('./CalendarView'));
const MensaView = lazy(() => import('./MensaView'));
const TaskDialog = lazy(() => import('./TaskDialog'));
const SettingsDialog = lazy(() => import('./SettingsDialog'));
const SecurityDialog = lazy(() => import('./SecurityDialog'));
const HistoryDialog = lazy(() => import('./HistoryDialog'));
const SearchGuide = lazy(() => import('./SearchGuide'));
import type { ChainHead } from '../../shared/protocol';
import type { ParsedTask } from '../lib/importParse';
import { exportTasks } from '../lib/exportTasks';
import type { CoursePatch, NewLink } from './SettingsDialog';
import SearchBar from './SearchBar';
import { createTask } from '../lib/tasks';
import { byDeadline } from '../lib/sort';
import { bestCourse } from '../search/score';
import type { SearchActions } from '../search';
import {
  closeJobs,
  endJob,
  FOCUS_PURPLE,
  focusJob,
  focusState,
  JobAppContext,
  notifyTaskCreated,
  notifyUndo,
  nudgeDeadlines,
  nudgeSession,
  openJobs,
  setJobState,
  startJob,
  syncJob,
  timerJob,
  timerState,
  type JobApp,
  type SyncState,
  type UndoNotice,
} from '../jobs';
import { applyDelta, diffAppData } from '../lib/sync';
import { inDays, toLocalISO } from '../lib/dateParse';
import { deadlineState } from '../lib/dates';
import { wakeAudio } from '../lib/chime';
import {
  changeOccurrence,
  KIND_LABELS,
  newLecture,
  occurrenceName,
  occurrenceShortName,
  occurrencesIn,
  removeLectures,
  saveSingleEvent,
  splitLecture,
  type LecturePatch,
  type Occurrence,
  type OccurrenceValues,
  type Timetable,
} from '../lib/timetable';
import type { SemesterPatch } from './SettingsDialog';
import type { SessionTarget } from './SessionPopover';
const SessionPopover = lazy(() => import('./SessionPopover'));

/** Import maps `course: db` onto an existing course from word starts and initials, not looser guesses. */
const FUZZY_COURSE_MIN_SCORE = 65;

const VIEW_LABELS: Record<View, string> = { kanban: 'Kanban', calendar: 'Calendar', mensa: 'Mensa' };


const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** “Read ch 5”, “Tutorial 3” and 2 more */
function titles(tasks: Task[]): string {
  const named = tasks.slice(0, 2).map((t) => `“${t.title}”`);
  const rest = tasks.length - named.length;
  return rest > 0 ? `${named.join(', ')} and ${rest} more` : named.join(' and ');
}

/** Once a day per account, after unlocking, the island lists the red (overdue) and orange (due soon) cards. */
const NUDGE_KEY = 'study-kanban.nudge.';
const NUDGE_DELAY_MS = 1500;

/** The island nudges this long before a session starts (while the app is open). */
const SESSION_NUDGE_MS = 30 * 60_000;
/** Occurrence keys already nudged, per account in sessionStorage (ids only), so a reload does not repeat them. */
const SESSION_NUDGED_KEY = 'study-kanban.sessionNudges.';

function readNudged(user: string): string[] {
  try {
    const list = JSON.parse(sessionStorage.getItem(SESSION_NUDGED_KEY + user) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Why the server state was not merged automatically:
 * - overlap: both sides edited the same entities
 * - rollback: the server chain does not extend what this device saw
 *   (restored from a backup, wiped, or tampered with)
 * - integrity: server entries failed signature/decryption checks
 */
export interface ConflictInfo {
  reason: 'overlap' | 'rollback' | 'integrity';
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

const CONFLICT_TEXT: Record<ConflictInfo['reason'], string> = {
  overlap:
    'Some of your changes clash with changes made on another device. Your local edits are kept until you choose.',
  rollback:
    'The server holds an older or different version than this device last saw (restored from a backup, or tampered with). Your local copy is kept until you choose.',
  integrity:
    'Data on the server failed its integrity check and was ignored. Your local copy is kept; you can overwrite the server with it.',
};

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

  /** A new task joins the bottom of its column, like dropping it there (moveTask). */
  const appendTask = (d: AppData, task: Task): AppData => {
    let at = d.tasks.length;
    for (let i = 0; i < d.tasks.length; i++) if (d.tasks[i].status === task.status) at = i + 1;
    const tasks = [...d.tasks];
    tasks.splice(at, 0, task);
    return { ...d, tasks };
  };

  /**
   * A destructive change: applied at once (no "are you sure"), then the island
   * shows what was done with an Undo button. Undo applies the reverse delta
   * (lib/sync.ts), so only what this change touched comes back and edits made
   * in the meantime stay.
   */
  const undoable = (fn: (d: AppData) => AppData, notice: Omit<UndoNotice, 'undo'>) => {
    const revert = diffAppData(fn(data), data);
    if (!revert) return;
    update(fn);
    notifyUndo({ ...notice, undo: () => update((d) => applyDelta(d, revert)) });
  };

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [view, setView] = useState<View>('kanban');
  const [mensaDate, setMensaDate] = useState<string | null>(null);
  const [dialogTask, setDialogTask] = useState<Task | 'new' | null>(null);
  const [newTaskStatus, setNewTaskStatus] = useState<Status>('todo');
  const [newTaskDeadline, setNewTaskDeadline] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  /** The session (or new event) whose popover is open, and what it is anchored to. */
  const [sessionPop, setSessionPop] = useState<{ target: SessionTarget; anchor: HTMLElement } | null>(null);

  // Background jobs (the search bar's island) belong to the unlocked account; before paint so none flash from another.
  useLayoutEffect(() => {
    openJobs(account.username);
    return closeJobs;
  }, [account.username]);

  const activeSemester =
    data.semesters.find((s) => s.id === data.activeSemesterId) ?? data.semesters[0];
  const activeSemesterCourses = activeSemester?.courses ?? [];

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

  const semesterTasks = useMemo(
    () =>
      data.tasks.filter(
        (t) => t.courseId === '' || activeSemester.courses.some((c) => c.id === t.courseId)
      ),
    [data.tasks, activeSemester]
  );

  const links = useMemo(() => data.links ?? [], [data.links]);

  const timetable: Timetable = useMemo(
    () => ({
      semester: activeSemester,
      lectures: (data.lectures ?? []).filter((l) => l.semesterId === activeSemester?.id),
      changes: data.lectureChanges ?? [],
    }),
    [data.lectures, data.lectureChanges, activeSemester]
  );

  // --- task operations ---

  const openNewTask = (status: Status, deadline = '') => {
    setNewTaskStatus(status);
    setNewTaskDeadline(deadline);
    setDialogTask('new');
  };

  /** From the search bar, where the new card may be off screen: the island says where it went. */
  const createQuickTask = (fields: Pick<Task, 'title' | 'courseId' | 'deadline'> & Partial<Pick<Task, 'status'>>) => {
    const task = createTask(fields);
    update((d) => appendTask(d, task));
    notifyTaskCreated(task, courseById.get(task.courseId) ?? null, setDialogTask);
  };

  const searchActions: SearchActions = {
    openTask: (t) => setDialogTask(t),
    createTask: createQuickTask,
    updateTask: (id, patch) => {
      const task = data.tasks.find((t) => t.id === id);
      if (task) saveTask({ ...task, ...patch });
    },
    setView,
    toggleTheme: onToggleTheme,
    openGuide: () => setGuideOpen(true),
    lock: account.onLock,
    openMensa: (date) => {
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
      // Focusing on a task means working on it: To do moves to Doing.
      if (task.status === 'todo') saveTask({ ...task, status: 'in_progress' });
      startJob(focusJob, focusState(taskId, work, pause, courseById.get(task.courseId)?.color ?? FOCUS_PURPLE), { replace: true });
    },
  };

  // --- island (src/jobs) ---

  /** What a job's expanded content may read and do. */
  const jobApp: JobApp = {
    tasks: data.tasks,
    courseById,
    openTask: (t) => setDialogTask(t),
    updateTask: searchActions.updateTask,
    setDeadlines: (ids, deadline) => setDeadlines(ids, deadline),
    retrySync: onRetrySync,
  };

  // Sync trouble shows in the island for as long as it lasts.
  const syncJobId = useRef<string | null>(null);
  useEffect(() => {
    if (!syncTrouble) {
      if (syncJobId.current) endJob(syncJobId.current);
      syncJobId.current = null;
    } else if (syncJobId.current) {
      setJobState(syncJobId.current, syncTrouble);
    } else {
      // Being offline must be noticed: it announces itself, then waits behind timers.
      syncJobId.current = startJob(syncJob, syncTrouble, { ephemeral: true, show: 'announce' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncTrouble?.pending, syncTrouble?.offline]);

  // The daily deadline nudge (red cards, then orange ones), a moment after unlocking.
  useEffect(() => {
    const key = `${NUDGE_KEY}${account.username}`;
    const today = inDays(0);
    try {
      if (localStorage.getItem(key) === today) return;
    } catch {
      return;
    }
    const timer = setTimeout(() => {
      const by = (state: string) => semesterTasks.filter((t) => deadlineState(t.deadline, t.status) === state).sort(byDeadline);
      const late = by('overdue');
      const soon = by('soon');
      if (late.length === 0 && soon.length === 0) return;
      try {
        localStorage.setItem(key, today);
      } catch {
        // Without storage it may nudge again next time; harmless.
      }
      nudgeDeadlines(
        late.map((t) => t.id),
        soon.map((t) => t.id)
      );
    }, NUDGE_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.username]);

  // The next session, 30 min ahead: checks at the next nudge time, and at least every minute.
  const nudgedRef = useRef(new Set<string>());
  useEffect(() => {
    const user = account.username;
    for (const key of readNudged(user)) nudgedRef.current.add(key);
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const now = Date.now();
      const today = toLocalISO(new Date(now));
      let next = Infinity;
      for (const occ of occurrencesIn(timetable, courseById, today, today)) {
        if (occ.cancelled) continue;
        const startsAt = new Date(`${occ.date}T${occ.start}:00`).getTime();
        const nudgeAt = startsAt - SESSION_NUDGE_MS;
        if (startsAt <= now || nudgedRef.current.has(occ.key)) continue;
        if (nudgeAt > now) {
          next = Math.min(next, nudgeAt);
          continue;
        }
        nudgedRef.current.add(occ.key);
        try {
          sessionStorage.setItem(SESSION_NUDGED_KEY + user, JSON.stringify([...nudgedRef.current].filter((k) => k.endsWith(today))));
        } catch {
          // Without storage a reload may nudge again; harmless.
        }
        nudgeSession({
          key: occ.key,
          kind: occ.lecture.kind,
          name: occurrenceName(occ),
          short: occurrenceShortName(occ),
          start: occ.start,
          end: occ.end,
          startsAt,
          room: occ.room,
          plannedRoom: occ.plannedRoom,
          note: occ.note,
          color: occ.course?.color ?? FOCUS_PURPLE,
        });
      }
      timer = setTimeout(check, Math.max(1000, Math.min(next - Date.now(), 60_000)));
    };
    check();
    return () => clearTimeout(timer);
  }, [timetable, courseById, account.username]);

  const importTasks = (tasks: ParsedTask[]) => {
    update((d) => {
      const semesters: Semester[] = d.semesters.map((s) => ({ ...s, courses: [...s.courses] }));
      const ensureSemester = (name: string): Semester => {
        const found = semesters.find((s) => s.name.toLowerCase() === name.toLowerCase());
        if (found) return found;
        const created: Semester = { id: uid('sem'), name, courses: [] };
        semesters.push(created);
        return created;
      };
      const active = semesters.find((s) => s.id === d.activeSemesterId) ?? semesters[0];
      const ensureCourse = (semester: Semester, name: string): Course => {
        const found =
          semester.courses.find((c) => c.name.toLowerCase() === name.toLowerCase()) ??
          bestCourse(semester.courses, name, FUZZY_COURSE_MIN_SCORE);
        if (found) return found;
        const created: Course = { id: uid('c'), name, color: nextCourseColor(semester.courses) };
        semester.courses.push(created);
        return created;
      };
      const created = Date.now();
      const newTasks = tasks.map((t, i) => {
        const semester = t.semester ? ensureSemester(t.semester) : active;
        const courseId = t.course ? ensureCourse(semester, t.course).id : '';
        return createTask({
          title: t.title,
          description: t.description,
          deadline: t.deadline,
          status: t.status,
          courseId,
          createdAt: created + i,
        });
      });
      return {
        ...d,
        tasks: [...d.tasks, ...newTasks],
        semesters,
      };
    });
    setSettingsOpen(false);
  };

  // Exports every task (across all semesters) as import-compatible text.
  const exportAll = () => {
    const text = exportTasks(data);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campus-desk-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };
  // Moves every Done task of the active semester into the Old column.
  const archiveDone = () => {
    const count = semesterTasks.filter((t) => t.status === 'done').length;
    if (count === 0) return;
    undoable((d) => {
      const semester = d.semesters.find((s) => s.id === d.activeSemesterId) ?? d.semesters[0];
      const doneIds = new Set(
        d.tasks
          .filter(
            (t) =>
              t.status === 'done' &&
              (t.courseId === '' || semester.courses.some((c) => c.id === t.courseId))
          )
          .map((t) => t.id)
      );
      if (doneIds.size === 0) return d;
      return {
        ...d,
        tasks: d.tasks.map((t) =>
          doneIds.has(t.id) ? { ...t, status: 'old' as const } : t
        ),
      };
    }, { icon: 'archive', heading: `Archived ${plural(count, 'done task')}`, message: `${activeSemester?.name ?? 'This semester'} · moved to Old` });
  };

  // Deletes every archived (Old) task of the active semester.
  const deleteOldTasks = () => {
    const oldIds = new Set(
      semesterTasks.filter((t) => t.status === 'old').map((t) => t.id)
    );
    if (oldIds.size === 0) return;
    const gone = semesterTasks.filter((t) => oldIds.has(t.id));
    undoable((d) => ({ ...d, tasks: d.tasks.filter((t) => !oldIds.has(t.id)) }), {
      heading: `Deleted ${plural(gone.length, 'archived task')}`,
      message: titles(gone),
      ...(gone.length === 1 && { task: gone[0], course: courseById.get(gone[0].courseId) ?? null }),
    });
  };

  // Sorts one column by deadline (soonest first, none last) in place: the
  // sorted tasks go back into the same array slots, so other columns and the
  // global order around them stay untouched.
  const sortColumnByDeadline = (status: Status) =>
    update((d) => {
      const at = d.tasks.map((t, i) => (t.status === status ? i : -1)).filter((i) => i >= 0);
      const sorted = at.map((i) => d.tasks[i]).sort(byDeadline);
      if (at.length === 0 || at.every((pos, k) => d.tasks[pos] === sorted[k])) return d;
      const tasks = [...d.tasks];
      at.forEach((pos, k) => {
        tasks[pos] = sorted[k];
      });
      return { ...d, tasks };
    });

  const sortByDeadlineAction = (status: Status): ColumnAction => ({
    id: 'sort-deadline',
    label: 'Sort by deadline',
    icon: 'sort',
    onRun: () => sortColumnByDeadline(status),
  });

  const columnActions: Partial<Record<Status, ColumnAction[]>> = {
    todo: [sortByDeadlineAction('todo')],
    in_progress: [sortByDeadlineAction('in_progress')],
    done: [sortByDeadlineAction('done')],
    old: [
      sortByDeadlineAction('old'),
      {
        id: 'archive-done',
        label: 'Move all Done here',
        icon: 'archive',
        showCollapsed: true,
        onRun: archiveDone,
      },
      { id: 'delete-old', label: 'Delete all archived', icon: 'trash', danger: true, onRun: deleteOldTasks },
    ],
  };

  const saveTask = (task: Task) => {
    const prev = data.tasks.find((t) => t.id === task.id);
    update((d) =>
      prev
        ? { ...d, tasks: d.tasks.map((t) => (t.id === task.id ? task : t)) }
        : appendTask(d, task)
    );
    // After the update commits, the card sits where it ends up (the done
    // column); the confetti fires there on the next paint.
    if (task.status === 'done' && prev?.status !== 'done') fireConfettiAtCard(task.id);
  };

  const deleteTask = (id: string) => {
    const task = data.tasks.find((t) => t.id === id);
    if (!task) return;
    undoable((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) }), {
      heading: 'Deleted task',
      task,
      course: courseById.get(task.courseId) ?? null,
    });
  };

  /** Several tasks get one deadline (the overdue nudge's "postpone all"). */
  const setDeadlines = (ids: string[], deadline: string) => {
    const set = new Set(ids);
    if (set.size === 0) return;
    undoable((d) => ({ ...d, tasks: d.tasks.map((t) => (set.has(t.id) ? { ...t, deadline } : t)) }), {
      icon: 'arrow-right',
      heading: `Moved ${plural(set.size, 'task')} to tomorrow`,
      message: titles(data.tasks.filter((t) => set.has(t.id))),
    });
  };

  const moveTask = (taskId: string, target: Status, overTaskId?: string, insertAfter = false) => {
    update((d) => {
      const tasks = [...d.tasks];
      const from = tasks.findIndex((t) => t.id === taskId);
      if (from < 0) return d;
      const [moved] = tasks.splice(from, 1);
      let at = tasks.length;
      if (overTaskId) {
        const i = tasks.findIndex((t) => t.id === overTaskId);
        if (i >= 0) at = insertAfter ? i + 1 : i;
      } else {
        for (let i = 0; i < tasks.length; i++) {
          if (tasks[i].status === target) at = i + 1;
        }
      }
      tasks.splice(at, 0, { ...moved, status: target });
      return { ...d, tasks };
    });
  };

  const moveDeadline = (taskId: string, deadline: string) =>
    update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === taskId ? { ...t, deadline } : t)),
    }));

  const reorderTask = (taskId: string, overTaskId: string) => {
    update((d) => {
      const from = d.tasks.findIndex((t) => t.id === taskId);
      const to = d.tasks.findIndex((t) => t.id === overTaskId);
      if (from < 0 || to < 0) return d;
      const tasks = [...d.tasks];
      const [moved] = tasks.splice(from, 1);
      tasks.splice(to, 0, moved);
      return { ...d, tasks };
    });
  };

  // --- link operations ---

  const addLink = (link: NewLink) =>
    update((d) => ({ ...d, links: [...(d.links ?? []), { ...link, id: uid('l') }] }));

  const updateLink = (id: string, patch: Partial<NewLink>) =>
    update((d) => ({
      ...d,
      links: (d.links ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));

  const removeLink = (id: string) => {
    const link = (data.links ?? []).find((l) => l.id === id);
    undoable((d) => ({ ...d, links: (d.links ?? []).filter((l) => l.id !== id) }), {
      heading: 'Deleted link',
      message: link?.title || link?.url || '',
    });
  };

  // --- semester / course operations ---

  const activateSemester = (id: string) => update((d) => ({ ...d, activeSemesterId: id }));

  const addSemester = (name: string) =>
    update((d) => ({
      ...d,
      semesters: [...d.semesters, { id: uid('sem'), name, courses: [] }],
    }));

  const renameSemester = (id: string, name: string) =>
    update((d) => ({
      ...d,
      semesters: d.semesters.map((s) => (s.id === id ? { ...s, name } : s)),
    }));

  const removeSemester = (id: string) => {
    const semester = data.semesters.find((s) => s.id === id);
    if (!semester || data.semesters.length <= 1 || id === data.activeSemesterId) return;
    const courseIds = new Set(semester.courses.map((c) => c.id));
    const affected = data.tasks.filter((t) => courseIds.has(t.courseId)).length;
    undoable((d) => removeLectures({
      ...d,
      tasks: d.tasks.filter((t) => !courseIds.has(t.courseId)),
      semesters: d.semesters.filter((s) => s.id !== id),
      ...(d.links && { links: d.links.filter((l) => l.semesterId !== id) }),
    }, (l) => l.semesterId === id), {
      heading: `Deleted semester “${semester.name}”`,
      message: `${plural(semester.courses.length, 'course')}, ${plural(affected, 'task')}`,
    });
  };

  const addCourse = (semesterId: string, name: string, moodleId: string) =>
    update((d) => ({
      ...d,
      semesters: d.semesters.map((s) =>
        s.id !== semesterId
          ? s
          : {
              ...s,
              courses: [
                ...s.courses,
                { id: uid('c'), name, color: nextCourseColor(s.courses), ...(moodleId && { moodleId }) },
              ],
            }
      ),
    }));

  const updateCourse = (semesterId: string, courseId: string, patch: CoursePatch) =>
    update((d) => ({
      ...d,
      semesters: d.semesters.map((s) =>
        s.id !== semesterId
          ? s
          : { ...s, courses: s.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c)) }
      ),
    }));

  const removeCourse = (semesterId: string, courseId: string) => {
    const semester = data.semesters.find((s) => s.id === semesterId);
    const course = semester?.courses.find((c) => c.id === courseId);
    if (!course) return;
    const affected = data.tasks.filter((t) => t.courseId === courseId).length;
    undoable((d) => removeLectures({
      ...d,
      tasks: d.tasks.filter((t) => t.courseId !== courseId),
      semesters: d.semesters.map((s) =>
        s.id !== semesterId ? s : { ...s, courses: s.courses.filter((c) => c.id !== courseId) }
      ),
      // Links survive their course; they just lose the association.
      ...(d.links && {
        links: d.links.map((l) => (l.courseId === courseId ? { ...l, courseId: '' } : l)),
      }),
    }, (l) => l.courseId === courseId), {
      heading: `Deleted course “${course.name}”`,
      message: affected ? `and its ${plural(affected, 'task')}` : 'It had no tasks',
    });
  };

  // --- timetable operations (lib/timetable.ts) ---

  const updateSemester = (id: string, patch: SemesterPatch) =>
    update((d) => ({ ...d, semesters: d.semesters.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  const addLecture = (semesterId: string, kind: LectureKind) => {
    const semester = data.semesters.find((s) => s.id === semesterId);
    if (!semester) return;
    const lecture = newLecture(uid('lec'), semester, kind);
    update((d) => ({ ...d, lectures: [...(d.lectures ?? []), lecture] }));
  };

  const updateLecture = (id: string, patch: Partial<Lecture>) =>
    update((d) => ({ ...d, lectures: (d.lectures ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)) }));

  const lectureName = (l: Lecture) => occurrenceName({ lecture: l, course: courseById.get(l.courseId) });

  const removeLecture = (id: string) => {
    const lecture = (data.lectures ?? []).find((l) => l.id === id);
    if (!lecture) return;
    setSessionPop(null);
    undoable((d) => removeLectures(d, (l) => l.id === id), {
      heading: `Deleted ${KIND_LABELS[lecture.kind].toLowerCase()}`,
      message: lectureName(lecture),
    });
  };

  const sessionLine = (occ: Occurrence) =>
    `${lectureName(occ.lecture)} · ${new Date(`${occ.plannedDate}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`;

  /**
   * A session's popover saved. "one": a change to this occurrence only.
   * "future": time and room go to a new slot from this date on (the old one
   * keeps the past weeks); cancel, move and note stay on this occurrence.
   */
  const changeSession = (occ: Occurrence, values: OccurrenceValues, scope: 'one' | 'future') => {
    setSessionPop(null);
    const { lecture, plannedDate } = occ;
    if (scope === 'future') {
      const patch: LecturePatch = {};
      if (values.start !== lecture.start) patch.start = values.start;
      if (values.end !== lecture.end) patch.end = values.end;
      if (values.room.trim() !== lecture.room) patch.room = values.room.trim();
      const newId = uid('lec');
      undoable(
        (d) => {
          const split = splitLecture(d, lecture.id, plannedDate, patch, newId);
          const id = split.lectures?.some((l) => l.id === newId) ? newId : lecture.id;
          return changeOccurrence(split, id, plannedDate, { ...values, ...patch, room: patch.room ?? lecture.room });
        },
        { icon: 'calendar', heading: 'Changed from now on', message: sessionLine(occ) }
      );
      return;
    }
    if (values.cancelled && !occ.cancelled) {
      undoable((d) => changeOccurrence(d, lecture.id, plannedDate, values), {
        icon: 'x',
        heading: 'Cancelled',
        message: sessionLine(occ),
      });
      return;
    }
    update((d) => changeOccurrence(d, lecture.id, plannedDate, values));
  };

  /** Drops this occurrence's change: back to what the timetable says. */
  const restoreSession = (occ: Occurrence) => {
    setSessionPop(null);
    undoable((d) => changeOccurrence(d, occ.lecture.id, occ.plannedDate, null), {
      icon: 'undo',
      heading: 'Restored the original',
      message: sessionLine(occ),
    });
  };

  const saveEvent = (lecture: Lecture, extra: Pick<OccurrenceValues, 'cancelled' | 'note'>) => {
    setSessionPop(null);
    update((d) => saveSingleEvent(d, lecture, extra));
  };

  const openSession = (occ: Occurrence, anchor: HTMLElement) => setSessionPop({ target: { occ }, anchor });

  /** "+ Event" on a calendar day: a draft single event that is only added on Save. */
  const newEvent = (date: string, anchor: HTMLElement) => {
    if (!activeSemester) return;
    setSessionPop({ target: { draft: newLecture(uid('lec'), activeSemester, 'exam', date) }, anchor });
  };

  return (
    <JobAppContext.Provider value={jobApp}>
      <div className={`app${sidebarCollapsed ? ' app--collapsed' : ''}`}>
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((c) => !c)}
          view={view}
          onViewChange={setView}
          tasks={semesterTasks}
          courseById={courseById}
          timetable={timetable}
          onOpenTask={(t) => setDialogTask(t)}
          onOpenSession={openSession}
          onOpenMensa={searchActions.openMensa}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenSecurity={() => setSecurityOpen(true)}
          onOpenHistory={history ? () => setHistoryOpen(true) : undefined}
        />
        <div className="app__body">
          <TopBar
            viewLabel={VIEW_LABELS[view]}
            semesterName={activeSemester?.name ?? ''}
            search={
              <SearchBar
                links={links}
                semesters={data.semesters}
                activeSemesterId={data.activeSemesterId}
                tasks={semesterTasks}
                courseById={courseById}
                actions={searchActions}
                app={{ view, theme }}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            }
          />
          {conflict && (
            <div className="conflictbar" role="alert">
              <span className="conflictbar__text">{CONFLICT_TEXT[conflict.reason]}</span>
              {conflict.theirs && (
                <button type="button" className="btn btn--small" onClick={onConflictTakeTheirs}>
                  Load server version
                </button>
              )}
              <button type="button" className="btn btn--small btn--primary" onClick={onConflictKeepMine}>
                {conflict.reason === 'overlap' ? 'Keep my changes' : 'Keep my copy'}
              </button>
            </div>
          )}

          <main className="app__main">
            {view === 'kanban' ? (
              <Board
                tasks={semesterTasks}
                courseById={courseById}
                onEdit={(t) => setDialogTask(t)}
                onAddTask={openNewTask}
                onDraggingChange={onDraggingChange}
                onMove={moveTask}
                onReorder={reorderTask}
                columnActions={columnActions}
              />
            ) : view === 'mensa' ? (
              <Suspense fallback={null}>
                <MensaView selected={mensaDate} onSelect={setMensaDate} />
              </Suspense>
            ) : (
              <Suspense fallback={null}>
                <CalendarView
                  tasks={semesterTasks}
                  courseById={courseById}
                  timetable={timetable}
                  onOpenSession={openSession}
                  onNewEvent={newEvent}
                  onEdit={(t) => setDialogTask(t)}
                  onMoveDeadline={moveDeadline}
                  onAddTask={(deadline) => openNewTask('todo', deadline)}
                  onDraggingChange={onDraggingChange}
                />
              </Suspense>
            )}
          </main>
        </div>

        {dialogTask && (
          <Suspense fallback={null}>
            <TaskDialog
              key={dialogTask === 'new' ? `new-${newTaskStatus}-${newTaskDeadline}` : dialogTask.id}
              task={dialogTask === 'new' ? null : dialogTask}
              initialStatus={newTaskStatus}
              initialDeadline={newTaskDeadline}
              courses={activeSemesterCourses}
              onDelete={deleteTask}
              onClose={() => setDialogTask(null)}
              onSave={saveTask}
            />
          </Suspense>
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
            onLock={account.onLock}
            courses={activeSemesterCourses}
            onImportTasks={importTasks}
            onExport={exportAll}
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
            lectures={data.lectures ?? []}
            onUpdateSemester={updateSemester}
            onAddLecture={addLecture}
            onUpdateLecture={updateLecture}
            onRemoveLecture={removeLecture}
          />
          </Suspense>
        )}

        {sessionPop && (
          <Suspense fallback={null}>
            <SessionPopover
              key={'occ' in sessionPop.target ? sessionPop.target.occ.key : sessionPop.target.draft.id}
              target={sessionPop.target}
              anchor={sessionPop.anchor}
              courses={activeSemesterCourses}
              courseById={courseById}
              onClose={() => setSessionPop(null)}
              onSave={changeSession}
              onRestore={restoreSession}
              onSaveEvent={saveEvent}
              onDelete={removeLecture}
            />
          </Suspense>
        )}

        {securityOpen && (
          <Suspense fallback={null}>
            <SecurityDialog account={account} onClose={() => setSecurityOpen(false)} />
          </Suspense>
        )}

        {historyOpen && history && (
          <Suspense fallback={null}>
            <HistoryDialog
              history={history}
              onClose={() => setHistoryOpen(false)}
              onRestore={(restored) => {
                setHistoryOpen(false);
                undoable(() => restored, { icon: 'history', heading: 'Restored an older version', message: 'Undo goes back to what you had' });
              }}
            />
          </Suspense>
        )}


      </div>
    </JobAppContext.Provider>
  );
}
