import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { AppData, Course, Semester, Status, Subtask, Task, View } from '../types';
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
const loadTaskSheet = () => import('./TaskSheet');
const TaskSheet = lazy(loadTaskSheet);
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
import { addSubtasks, newSubtask, withSubtasks } from '../lib/subtasks';
import { openSearchWith } from '../search/prefill';
import { commandPill, datePill, pill } from '../search/tokens';
import { CardEditContext, type CardEdit } from './TaskCard';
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
  notify,
  notifyTaskCreated,
  notifyUndo,
  nudgeDeadlines,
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
import { inDays } from '../lib/dateParse';
import { deadlineState } from '../lib/dates';
import { wakeAudio } from '../lib/chime';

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
  // The task open in the sheet, by id: it always shows the live task.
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

  const activeSemester =
    data.semesters.find((s) => s.id === data.activeSemesterId) ?? data.semesters[0];
  const activeSemesterCourses = activeSemester?.courses ?? [];
  // Gone (deleted, or undone elsewhere) closes the sheet.
  const sheetTask = (sheetTaskId && data.tasks.find((t) => t.id === sheetTaskId)) || null;
  const closeSheet = useCallback(() => setSheetTaskId(null), []);
  // Loaded ahead, so the first card opened already grows instead of waiting for the chunk.
  useEffect(() => {
    const id = setTimeout(loadTaskSheet, 1500);
    return () => clearTimeout(id);
  }, []);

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

  // --- task operations ---

  /** "Add task" in a column or on a calendar day: the search bar's `task`, preset to that column or day. */
  const openNewTask = (status: Status, deadline = '') =>
    openSearchWith({
      tokens: [pill(commandPill('task', 'task')), ...(deadline ? [pill(datePill(deadline))] : [])],
      status: status === 'todo' ? undefined : status,
    });

  /** From the search bar, where the new card may be off screen: the island says where it went. */
  const createQuickTask = (fields: Pick<Task, 'title' | 'courseId' | 'deadline'> & Partial<Pick<Task, 'status'>>) => {
    const task = createTask(fields);
    update((d) => appendTask(d, task));
    notifyTaskCreated(task, courseById.get(task.courseId) ?? null, openTask);
  };

  const searchActions: SearchActions = {
    openTask,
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
      // Focusing on a task means working on it: To do (or Backlog) moves to Doing.
      if (task.status === 'todo' || task.status === 'backlog') saveTask({ ...task, status: 'in_progress' });
      startJob(focusJob, focusState(taskId, work, pause, courseById.get(task.courseId)?.color ?? FOCUS_PURPLE), { replace: true });
    },
  };

  // --- island (src/jobs) ---

  /** What a job's expanded content may read and do. */
  const jobApp: JobApp = {
    tasks: data.tasks,
    courseById,
    openTask,
    updateTask: searchActions.updateTask,
    setDeadlines: (ids, deadline) => setDeadlines(ids, deadline),
    pullToTodo: (ids) => pullToTodo(ids),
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
        const task = createTask({
          title: t.title,
          description: t.description,
          deadline: t.deadline,
          status: t.status,
          courseId,
          createdAt: created + i,
        });
        return withSubtasks(task, addSubtasks([], t.subtasks.map((st) => newSubtask(st.title, st.done))));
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
      notify({ icon: 'to-backlog', heading: 'Nothing to move', message: 'Every To do task is due within 2 weeks' });
      return;
    }
    undoable((d) => ({ ...d, tasks: d.tasks.map((t) => (ids.has(t.id) ? { ...t, status: 'backlog' as const } : t)) }), {
      icon: 'to-backlog',
      heading: `Moved ${plural(ids.size, 'task')} to Backlog`,
      message: titles(semesterTasks.filter((t) => ids.has(t.id))),
    });
  };

  const columnActions: Partial<Record<Status, ColumnAction[]>> = {
    backlog: [sortByDeadlineAction('backlog')],
    todo: [
      {
        id: 'send-to-backlog',
        label: 'Send undated tasks and ones due in over 2 weeks to Backlog',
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

  const saveSubtasks = (id: string, subtasks: Subtask[]) =>
    update((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? withSubtasks(t, subtasks) : t)) }));

  /** A field edit from the sheet or a card: saved at once, like a drag. */
  const patchTask = (id: string, patch: Partial<Task>) => {
    const task = data.tasks.find((t) => t.id === id);
    if (task) saveTask({ ...task, ...patch });
  };

  const cardEdit: CardEdit = { courses: activeSemesterCourses, patch: patchTask };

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

  /** Backlog -> To do: one card goes to the end of To do; several (the nudge) with undo. */
  const pullTask = (task: Task) => moveTask(task.id, 'todo');
  const pullToTodo = (ids: string[]) => {
    const set = new Set(data.tasks.filter((t) => ids.includes(t.id) && t.status === 'backlog').map((t) => t.id));
    if (set.size === 0) return;
    undoable((d) => ({ ...d, tasks: d.tasks.map((t) => (set.has(t.id) ? { ...t, status: 'todo' as const } : t)) }), {
      icon: 'arrow-right',
      heading: `Moved ${plural(set.size, 'task')} to To do`,
      message: titles(data.tasks.filter((t) => set.has(t.id))),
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
    undoable((d) => ({
      tasks: d.tasks.filter((t) => !courseIds.has(t.courseId)),
      semesters: d.semesters.filter((s) => s.id !== id),
      ...(d.links && { links: d.links.filter((l) => l.semesterId !== id) }),
      activeSemesterId: d.activeSemesterId,
    }), {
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
    undoable((d) => ({
      tasks: d.tasks.filter((t) => t.courseId !== courseId),
      semesters: d.semesters.map((s) =>
        s.id !== semesterId ? s : { ...s, courses: s.courses.filter((c) => c.id !== courseId) }
      ),
      // Links survive their course; they just lose the association.
      ...(d.links && {
        links: d.links.map((l) => (l.courseId === courseId ? { ...l, courseId: '' } : l)),
      }),
      activeSemesterId: d.activeSemesterId,
    }), {
      heading: `Deleted course “${course.name}”`,
      message: affected ? `and its ${plural(affected, 'task')}` : 'It had no tasks',
    });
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
          onOpenTask={openTask}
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
              <CardEditContext.Provider value={cardEdit}>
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
              </CardEditContext.Provider>
            ) : view === 'mensa' ? (
              <Suspense fallback={null}>
                <MensaView selected={mensaDate} onSelect={setMensaDate} />
              </Suspense>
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

        {sheetTask && (
          <Suspense fallback={null}>
            <TaskSheet
              key={sheetTask.id}
              task={sheetTask}
              courses={activeSemesterCourses}
              onPatch={(patch) => patchTask(sheetTask.id, patch)}
              onSubtasks={(subtasks) => saveSubtasks(sheetTask.id, subtasks)}
              onDelete={() => {
                deleteTask(sheetTask.id);
                closeSheet();
              }}
              onClose={closeSheet}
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
