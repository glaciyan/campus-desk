import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import confetti from 'canvas-confetti';
import type { AppData, Course, Semester, Status, Task, View } from '../types';
import { nextCourseColor, uid } from '../seed';
import Board from './Board';
import type { ColumnAction } from './Column';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import TableView from './TableView';
import CalendarView from './CalendarView';
import SecurityDialog from './SecurityDialog';
import HistoryDialog from './HistoryDialog';
import type { ChainHead } from '../../shared/protocol';
import ImportDialog from './ImportDialog';
import type { ParsedTask } from '../lib/importParse';
import { exportTasks } from '../lib/exportTasks';
import TaskDialog from './TaskDialog';
import CourseManager from './CourseManager';

const VIEW_LABELS: Record<View, string> = { kanban: 'Kanban', table: 'Table', calendar: 'Calendar' };

const CONFETTI_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#ef4444'];


function fireConfetti() {
  confetti({
    particleCount: 130,
    spread: 75,
    startVelocity: 38,
    origin: { y: 0.6 },
    colors: CONFETTI_COLORS,
  });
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
}

export default function Workspace({ data, setData, theme, onToggleTheme, account, history, onDraggingChange, conflict, onConflictKeepMine, onConflictTakeTheirs }: Props) {
  const update = (fn: (d: AppData) => AppData) => setData((d) => (d === null ? d : fn(d)));

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [view, setView] = useState<View>('kanban');
  const [courseFilter, setCourseFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [dialogTask, setDialogTask] = useState<Task | 'new' | null>(null);
  const [newTaskStatus, setNewTaskStatus] = useState<Status>('todo');
  const [newTaskDeadline, setNewTaskDeadline] = useState('');
  const [managerOpen, setManagerOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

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

  const visibleTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return semesterTasks.filter(
      (t) =>
        (courseFilter === 'all' || t.courseId === courseFilter) &&
        (!q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
    );
  }, [semesterTasks, courseFilter, query]);

  useEffect(() => {
    setCourseFilter('all');
  }, [data.activeSemesterId]);

  const toggleCourseFilter = (courseId: string) =>
    setCourseFilter((f) => (f === courseId ? 'all' : courseId));

  // --- task operations ---

  const openNewTask = (status: Status, deadline = '') => {
    setNewTaskStatus(status);
    setNewTaskDeadline(deadline);
    setDialogTask('new');
  };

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
        const found = semester.courses.find((c) => c.name.toLowerCase() === name.toLowerCase());
        if (found) return found;
        const created: Course = { id: uid('c'), name, color: nextCourseColor(semester.courses) };
        semester.courses.push(created);
        return created;
      };
      const created = Date.now();
      const newTasks = tasks.map((t, i) => {
        const semester = t.semester ? ensureSemester(t.semester) : active;
        const courseId = t.course ? ensureCourse(semester, t.course).id : '';
        return {
          id: uid('t'),
          title: t.title,
          description: t.description,
          deadline: t.deadline,
          status: t.status,
          courseId,
          createdAt: created + i,
        };
      });
      return {
        ...d,
        tasks: [...newTasks, ...d.tasks],
        semesters,
      };
    });
    setImportOpen(false);
  };

  // Exports every task (across all semesters) as import-compatible text.
  const exportAll = () => {
    const text = exportTasks(data);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `study-kanban-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };
  // Moves every Done task of the active semester into the Old column.
  const archiveDone = () => {
    update((d) => {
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
    });
  };

  // Deletes every archived (Old) task of the active semester.
  const deleteOldTasks = () => {
    const oldIds = new Set(
      semesterTasks.filter((t) => t.status === 'old').map((t) => t.id)
    );
    if (oldIds.size === 0) return;
    if (!window.confirm(`Delete all ${oldIds.size} archived task${oldIds.size === 1 ? '' : 's'}?`))
      return;
    update((d) => ({ ...d, tasks: d.tasks.filter((t) => !oldIds.has(t.id)) }));
  };

  const columnActions: Partial<Record<Status, ColumnAction[]>> = {
    old: [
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
    if (task.status === 'done' && prev?.status !== 'done') fireConfetti();
    update((d) => ({
      ...d,
      tasks: prev ? d.tasks.map((t) => (t.id === task.id ? task : t)) : [task, ...d.tasks],
    }));
  };

  const deleteTask = (id: string) => {
    if (!window.confirm('Delete this task?')) return;
    update((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) }));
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
    if (affected > 0 && !window.confirm(`Delete "${semester.name}" and its ${affected} tasks?`)) {
      return;
    }
    update((d) => ({
      tasks: d.tasks.filter((t) => !courseIds.has(t.courseId)),
      semesters: d.semesters.filter((s) => s.id !== id),
      activeSemesterId: d.activeSemesterId,
    }));
  };

  const addCourse = (semesterId: string, name: string) =>
    update((d) => ({
      ...d,
      semesters: d.semesters.map((s) =>
        s.id !== semesterId
          ? s
          : {
              ...s,
              courses: [
                ...s.courses,
                { id: uid('c'), name, color: nextCourseColor(s.courses) },
              ],
            }
      ),
    }));

  const renameCourse = (semesterId: string, courseId: string, name: string) =>
    update((d) => ({
      ...d,
      semesters: d.semesters.map((s) =>
        s.id !== semesterId
          ? s
          : { ...s, courses: s.courses.map((c) => (c.id === courseId ? { ...c, name } : c)) }
      ),
    }));

  const setCourseColor = (semesterId: string, courseId: string, color: string) =>
    update((d) => ({
      ...d,
      semesters: d.semesters.map((s) =>
        s.id !== semesterId
          ? s
          : { ...s, courses: s.courses.map((c) => (c.id === courseId ? { ...c, color } : c)) }
      ),
    }));

  const removeCourse = (semesterId: string, courseId: string) => {
    const semester = data.semesters.find((s) => s.id === semesterId);
    const course = semester?.courses.find((c) => c.id === courseId);
    if (!course) return;
    const affected = data.tasks.filter((t) => t.courseId === courseId).length;
    if (affected > 0 && !window.confirm(`Delete "${course.name}" and its ${affected} tasks?`)) {
      return;
    }
    update((d) => ({
      tasks: d.tasks.filter((t) => t.courseId !== courseId),
      semesters: d.semesters.map((s) =>
        s.id !== semesterId ? s : { ...s, courses: s.courses.filter((c) => c.id !== courseId) }
      ),
      activeSemesterId: d.activeSemesterId,
    }));
  };

  return (
    <div className={`app${sidebarCollapsed ? ' app--collapsed' : ''}`}>
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((c) => !c)}
        view={view}
        onViewChange={setView}
        courses={activeSemesterCourses}
        courseFilter={courseFilter}
        taskCountByCourse={taskCountByCourse}
        onCourseFilterChange={toggleCourseFilter}
        onOpenManager={() => setManagerOpen(true)}
        onOpenSecurity={() => setSecurityOpen(true)}
        onOpenHistory={history ? () => setHistoryOpen(true) : undefined}
      />
      <div className="app__body">
        <TopBar
          viewLabel={VIEW_LABELS[view]}
          taskCount={visibleTasks.length}
          semesters={data.semesters}
          activeSemesterId={data.activeSemesterId}
          onSelectSemester={activateSemester}
          query={query}
          onQueryChange={setQuery}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onLock={account.onLock}
          onNewTask={() => openNewTask('todo')}
          onOpenImport={() => setImportOpen(true)}
          onExport={exportAll}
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
              tasks={visibleTasks}
              courseById={courseById}
              onEdit={(t) => setDialogTask(t)}
              onAddTask={openNewTask}
              onDraggingChange={onDraggingChange}
              onMove={moveTask}
              onReorder={reorderTask}
              columnActions={columnActions}
            />
          ) : view === 'table' ? (
            <TableView
              tasks={visibleTasks}
              courseById={courseById}
              onEdit={(t) => setDialogTask(t)}
            />
          ) : (
            <CalendarView
              tasks={visibleTasks}
              courseById={courseById}
              onEdit={(t) => setDialogTask(t)}
              onMoveDeadline={moveDeadline}
              onAddTask={(deadline) => openNewTask('todo', deadline)}
              onDraggingChange={onDraggingChange}
            />
          )}
        </main>
      </div>

      {dialogTask && (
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
      )}

      {managerOpen && (
        <CourseManager
          semesters={data.semesters}
          activeSemesterId={data.activeSemesterId}
          taskCountByCourse={taskCountByCourse}
          onClose={() => setManagerOpen(false)}
          onActivateSemester={activateSemester}
          onAddSemester={addSemester}
          onRenameSemester={renameSemester}
          onRemoveSemester={removeSemester}
          onAddCourse={addCourse}
          onRenameCourse={renameCourse}
          onRemoveCourse={removeCourse}
          onSetCourseColor={setCourseColor}
        />
      )}

      {securityOpen && (
        <SecurityDialog account={account} onClose={() => setSecurityOpen(false)} />
      )}

      {historyOpen && history && (
        <HistoryDialog
          history={history}
          onClose={() => setHistoryOpen(false)}
          onRestore={(restored) => {
            update(() => restored);
            setHistoryOpen(false);
          }}
        />
      )}


      {importOpen && (
        <ImportDialog
          courses={activeSemesterCourses}
          onImport={importTasks}
          onClose={() => setImportOpen(false)}
        />
      )}
    </div>
  );
}
