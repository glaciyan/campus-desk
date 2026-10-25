import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  useDraggable,
  useDroppable,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { locale, t } from '../i18n';
import type { Course, Task } from '../types';
import { sortForTable } from '../lib/sort';
import { CardView } from './TaskCard';
import Icon from './Icons';
import { primeCardSounds } from '../lib/chime';
import { courseStyle } from './CoursePill';
import { fromISO, shiftISO, toLocalISO } from '../lib/dateParse';
import { daysUntil, startOfToday } from '../lib/dates';
import {
  ARROW_STEPS,
  DWELL_MS,
  centerOf,
  centeredOn,
  dragFeedback,
  dragPoint,
  dropAnimation,
  openOnEnter,
  screenReaderInstructions,
  targetsAt,
  useDragSensors,
  useDwell,
} from '../lib/dnd';
import IconButton from './IconButton';

interface Props {
  tasks: Task[];
  courseById: Map<string, Course>;
  onEdit: (task: Task) => void;
  /** A drop: the new deadline ('' removes it); `hidden` when the task lands out of sight. */
  onMoveDeadline: (taskId: string, deadline: string, hidden: boolean) => void;
  onAddTask: (deadline: string) => void;
  onDraggingChange?: (dragging: boolean) => void;
}

type DragKind = 'chip' | 'card';
type DragData = { taskId: string; kind: DragKind };

/**
 * The task a draggable id (`chip:<id>` / `card:<id>`) carries. Read from the id,
 * not dnd-kit's `data`: turning the month unmounts the chip mid-drag, and its
 * data goes with it.
 */
const dragOf = (id: UniqueIdentifier): DragData => {
  const [kind, ...rest] = String(id).split(':');
  return { kind: kind as DragKind, taskId: rest.join(':') };
};

/** Drop targets besides the day cells (whose ids are their yyyy-mm-dd keys). */
const NO_DEADLINE = 'no-deadline';
const PREV_MONTH = 'month:-1';
const NEXT_MONTH = 'month:1';
const isDayKey = (id: string) => /^\d{4}-\d{2}-\d{2}$/.test(id);

/** While a drag rests on a month arrow, the months keep turning at this pace. */
const FLIP_REPEAT_MS = 900;

const longDate = (key: string) =>
  fromISO(key).toLocaleDateString(locale(true), { weekday: 'long', month: 'long', day: 'numeric' });

const GRID_GAP = 7;
// Day cell geometry (px), kept in sync with .calendar__day in index.css.
const CELL_PADDING = 7;
const NUM_HEIGHT = 28;
const ROW_GAP = 3;
const CHIP_HEIGHT = 25;

const daysFromToday = (date: Date) => daysUntil(toLocalISO(date));

function relativeDay(date: Date): string {
  const days = daysFromToday(date);
  if (days === 0) return t('deadline.short.today');
  if (days === 1) return t('deadline.short.tomorrow');
  if (days === -1) return t('calendar.yesterday');
  return days > 0 ? t('deadline.in', { count: days }) : t('count.daysAgo', { count: -days });
}

// How many chip rows (chips plus the "+N more" line) fit in a square cell.
function rowsForCell(size: number): number {
  const available = size - 2 * CELL_PADDING - NUM_HEIGHT;
  return Math.max(1, Math.floor(available / (CHIP_HEIGHT + ROW_GAP)));
}

// Panel subtitle, e.g. "2 tasks due tomorrow" / "1 task was due 3 days ago".
function daySummary(count: number, date: Date): string {
  const rel = relativeDay(date);
  if (count === 0) return rel.charAt(0).toUpperCase() + rel.slice(1);
  return t(daysFromToday(date) < 0 ? 'calendar.duePast' : 'calendar.dueFuture', { count, when: rel });
}

// Weekday headers, Monday first, in the app's language.
const weekdays = () => Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(true), { weekday: 'short' }));

export default function CalendarView({
  tasks,
  courseById,
  onEdit,
  onMoveDeadline,
  onAddTask,
  onDraggingChange = () => {},
}: Props) {
  const todayKey = toLocalISO(startOfToday());
  const [month, setMonth] = useState(() => {
    const t = startOfToday();
    return { y: t.getFullYear(), m: t.getMonth() };
  });
  const [selected, setSelected] = useState(todayKey);
  const [active, setActive] = useState<DragData | null>(null);
  const [rows, setRows] = useState(3);
  const gridRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => setRows(rowsForCell((grid.clientWidth - 6 * GRID_GAP) / 7));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of sortForTable(tasks)) {
      if (!t.deadline) continue;
      const list = map.get(t.deadline);
      if (list) list.push(t);
      else map.set(t.deadline, [t]);
    }
    return map;
  }, [tasks]);

  const first = new Date(month.y, month.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const cellCount = Math.ceil((offset + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, i) => new Date(month.y, month.m, 1 - offset + i));

  const shiftMonth = (delta: number) =>
    setMonth(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const goToday = () => {
    const t = startOfToday();
    setMonth({ y: t.getFullYear(), m: t.getMonth() });
    setSelected(todayKey);
  };

  const pick = (d: Date) => {
    setSelected(toLocalISO(d));
    if (d.getMonth() !== month.m) setMonth({ y: d.getFullYear(), m: d.getMonth() });
  };

  // --- dragging: a chip or a panel card onto a day, a month arrow or "No deadline" ---

  const [overId, setOverId] = useState<string | null>(null);
  const feedback = dragFeedback(onDraggingChange);
  // The tasks for dnd-kit's callbacks, which run between renders.
  const byIdRef = useRef(byId);
  byIdRef.current = byId;
  const droppedRef = useRef<string | null>(null);

  // Resting on a month arrow turns the month (and keeps turning).
  useDwell(
    active && (overId === PREV_MONTH || overId === NEXT_MONTH) ? overId : null,
    (id) => shiftMonth(id === PREV_MONTH ? -1 : 1),
    DWELL_MS,
    FLIP_REPEAT_MS
  );

  // Whatever holds the point: the pointer, or for the keyboard the lifted chip's middle.
  const collisionDetection = useCallback<CollisionDetection>((args) => targetsAt(args, dragPoint(args), () => true).slice(0, 1), []);

  /**
   * Keys while a task is held: arrows by a day or a week, Page Up/Down by a
   * month (the held task stays on its spot in the grid), Delete onto "No deadline".
   */
  const keyboardCoordinates = useCallback<KeyboardCoordinateGetter>((event, { context }) => {
    const { active, over, collisionRect, droppableRects } = context;
    if (!active || !collisionRect) return undefined;
    const target = (key: string) => {
      const rect = droppableRects.get(key);
      return rect ? centeredOn(centerOf(rect), collisionRect) : undefined;
    };
    if (event.code === 'PageUp' || event.code === 'PageDown') {
      event.preventDefault();
      shiftMonth(event.code === 'PageUp' ? -1 : 1);
      return undefined;
    }
    if (event.code === 'Delete' || event.code === 'Backspace') {
      event.preventDefault();
      return target(NO_DEADLINE);
    }
    const step = ARROW_STEPS[event.code];
    if (!step) return undefined;
    event.preventDefault();
    const from = over && isDayKey(String(over.id)) ? String(over.id) : byIdRef.current.get(dragOf(active.id).taskId)?.deadline ?? '';
    return from ? target(shiftISO(from, step.x + 7 * step.y)) : undefined;
  }, []);

  const sensors = useDragSensors(keyboardCoordinates);

  const onDragStart = (event: DragStartEvent) => {
    feedback.start();
    droppedRef.current = null;
    setActive(dragOf(event.active.id));
  };

  const onDragOver = ({ over }: DragOverEvent) => setOverId(over ? String(over.id) : null);

  const finish = () => {
    feedback.stop();
    setActive(null);
    setOverId(null);
  };

  /** Whether `task`, due `day`, gets a chip of its own there or hides behind "+N more". */
  const hiddenOn = (task: Task, day: string) => {
    const list = sortForTable([...(tasksByDay.get(day) ?? []).filter((t) => t.id !== task.id), { ...task, deadline: day }]);
    const shown = list.length <= rows ? list.length : rows - 1;
    return list.findIndex((t) => t.id === task.id) >= shown;
  };

  const onDragEnd = (event: DragEndEvent) => {
    finish();
    const { over } = event;
    const task = byId.get(dragOf(event.active.id).taskId);
    if (!over || !task) return;
    const target = String(over.id);
    // A month arrow only turns the page: dropping on it changes nothing.
    const deadline = target === NO_DEADLINE ? '' : isDayKey(target) ? target : null;
    if (deadline === null || deadline === task.deadline) return;
    droppedRef.current = target;
    // Gone from the calendar, or into a cell too full to show it: the island says where it went.
    onMoveDeadline(task.id, deadline, deadline === '' || hiddenOn(task, deadline));
  };

  const titleOf = (id: UniqueIdentifier) => byId.get(dragOf(id).taskId)?.title ?? '';

  /** The screen reader's words for the target `id`. */
  const describeOver = (title: string, id: string) => {
    if (id === NO_DEADLINE) return t('dnd.overNoDeadline', { title });
    if (id === PREV_MONTH || id === NEXT_MONTH) {
      const d = new Date(month.y, month.m + (id === PREV_MONTH ? -1 : 1), 1);
      return t('dnd.overMonth', { title, month: d.toLocaleDateString(locale(true), { month: 'long', year: 'numeric' }) });
    }
    return t('dnd.overDay', { title, date: longDate(id) });
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => t('dnd.picked', { title: titleOf(active.id) }),
    onDragOver: ({ active, over }) => {
      const title = titleOf(active.id);
      return over ? describeOver(title, String(over.id)) : t('dnd.overNone', { title });
    },
    onDragEnd: ({ active }) => {
      const title = titleOf(active.id);
      const drop = droppedRef.current;
      if (!drop) return t('dnd.cancelled', { title });
      return drop === NO_DEADLINE ? t('dnd.droppedNoDeadline', { title }) : t('dnd.droppedDay', { title, date: longDate(drop) });
    },
    onDragCancel: ({ active }) => t('dnd.cancelled', { title: titleOf(active.id) }),
  };

  const selectedDate = fromISO(selected);
  const selectedTasks = tasksByDay.get(selected) ?? [];
  const activeTask = active ? byId.get(active.taskId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      // Turning the month swaps every day cell mid-drag.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ announcements, screenReaderInstructions: screenReaderInstructions('dnd.instructionsCalendar') }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={finish}
    >
      <div className="calendar" onPointerDownCapture={primeCardSounds}>
        <section className="calendar__main">
          <div className="calendar__head">
            <h2 className="calendar__month">
              {first.toLocaleDateString(locale(true), { month: 'long', year: 'numeric' })}
            </h2>
            <div className="calendar__nav">
              <button type="button" className="btn" onClick={goToday}>
                {t('common.today')}
              </button>
              <MonthDrop id={PREV_MONTH}>
                <IconButton look="box" icon="chevron-left" label={t('calendar.prev')} onClick={() => shiftMonth(-1)} />
              </MonthDrop>
              <MonthDrop id={NEXT_MONTH}>
                <IconButton look="box" icon="chevron-right" label={t('calendar.next')} onClick={() => shiftMonth(1)} />
              </MonthDrop>
            </div>
          </div>

          <div className="calendar__scroll">
            <div className="calendar__grid" ref={gridRef}>
              {weekdays().map((wd) => (
                <div key={wd} className="calendar__weekday">
                  {wd}
                </div>
              ))}
              {cells.map((d) => {
                const key = toLocalISO(d);
                return (
                  <DayCell
                    key={key}
                    date={d}
                    dayKey={key}
                    tasks={tasksByDay.get(key) ?? []}
                    rows={rows}
                    courseById={courseById}
                    outside={d.getMonth() !== month.m}
                    isSelected={key === selected}
                    isToday={key === todayKey}
                    onPick={() => pick(d)}
                    onAdd={() => {
                      pick(d);
                      onAddTask(key);
                    }}
                  />
                );
              })}
            </div>
          </div>
        </section>

        <aside className="calendar__panel">
          <div className="calendar__panel-head">
            <h2>
              {selectedDate.toLocaleDateString(locale(true), {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </h2>
            <p>{daySummary(selectedTasks.length, selectedDate)}</p>
          </div>
          {active && <NoDeadlineDrop />}
          {selectedTasks.map((t) => (
            <DraggableCard
              key={t.id}
              task={t}
              course={courseById.get(t.courseId)}
              onEdit={onEdit}
            />
          ))}
          {selectedTasks.length === 0 && (
            <p className="calendar__empty">{t('calendar.empty')}</p>
          )}
        </aside>
      </div>

      <DragOverlay dropAnimation={dropAnimation}>
        {activeTask && active?.kind === 'chip' ? (
          <Chip task={activeTask} course={courseById.get(activeTask.courseId)} overlay />
        ) : activeTask ? (
          <CardView task={activeTask} course={courseById.get(activeTask.courseId)} overlay />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

interface DayCellProps {
  date: Date;
  dayKey: string;
  tasks: Task[];
  rows: number;
  courseById: Map<string, Course>;
  outside: boolean;
  isSelected: boolean;
  isToday: boolean;
  onPick: () => void;
  onAdd: () => void;
}

function DayCell({
  date,
  dayKey,
  tasks,
  rows,
  courseById,
  outside,
  isSelected,
  isToday,
  onPick,
  onAdd,
}: DayCellProps) {
  const { setNodeRef, isOver } = useDroppable({ id: dayKey });
  const shown = tasks.length <= rows ? tasks : tasks.slice(0, rows - 1);
  const hidden = tasks.length - shown.length;

  return (
    <div
      ref={setNodeRef}
      className={`calendar__day${outside ? ' calendar__day--outside' : ''}${
        isSelected ? ' calendar__day--selected' : ''
      }${isToday ? ' calendar__day--today' : ''}${isOver ? ' calendar__day--over' : ''}`}
    >
      <button
        type="button"
        className="calendar__day-hit"
        aria-pressed={isSelected}
        aria-label={t('calendar.dayLabel', {
          date: date.toLocaleDateString(locale(true), { weekday: 'long', month: 'long', day: 'numeric' }),
          tasks: t('count.tasks', { count: tasks.length }),
        })}
        onClick={onPick}
      />
      <span className="calendar__num">{date.getDate()}</span>
      <button
        type="button"
        className="calendar__add"
        aria-label={t('calendar.addOn', { date: date.toLocaleDateString(locale(true), { month: 'long', day: 'numeric' }) })}
        title={t('calendar.add')}
        onClick={onAdd}
      >
        <Icon name="plus" size={15} />
      </button>
      {shown.map((t) => (
        <DraggableChip key={t.id} task={t} course={courseById.get(t.courseId)} onPick={onPick} />
      ))}
      {hidden > 0 && <span className="calendar__more">{t('calendar.more', { count: hidden })}</span>}
    </div>
  );
}

interface ChipProps {
  task: Task;
  course?: Course;
  overlay?: boolean;
}

function Chip({ task, course, overlay }: ChipProps) {
  return (
    <span
      className={`calendar__chip${overlay ? ' calendar__chip--overlay' : ''}`}
      data-status={task.status}
      style={course ? courseStyle(course.color) : undefined}
    >
      <span className="calendar__chip-dot" />
      <span className="calendar__chip-title">{task.title}</span>
    </span>
  );
}

function DraggableChip({ task, course, onPick }: ChipProps & { onPick: () => void }) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `chip:${task.id}`,
    attributes: { roleDescription: t('dnd.roleTask') },
  });
  return (
    <span
      ref={setNodeRef}
      className={`calendar__chip-slot${isDragging ? ' calendar__chip-slot--dragging' : ''}`}
      aria-label={task.title}
      onClick={onPick}
      {...attributes}
      {...listeners}
      // Enter shows the day in the panel, like a click.
      onKeyDown={openOnEnter(listeners?.onKeyDown, onPick, isDragging)}
    >
      <Chip task={task} course={course} />
    </span>
  );
}

function DraggableCard({
  task,
  course,
  onEdit,
}: {
  task: Task;
  course?: Course;
  onEdit: (task: Task) => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `card:${task.id}`,
    attributes: { roleDescription: t('dnd.roleTask') },
  });
  return (
    <div
      ref={setNodeRef}
      className={`card-slot${isDragging ? ' card-slot--dragging' : ''}`}
      aria-label={task.title}
      {...attributes}
      {...listeners}
      onKeyDown={openOnEnter(listeners?.onKeyDown, () => onEdit(task), isDragging)}
    >
      <CardView task={task} course={course} onEdit={onEdit} />
    </div>
  );
}

/** A month arrow that, with a task held over it, turns the month (see useDwell above). */
function MonthDrop({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <span ref={setNodeRef} className={`calendar__month-drop${isOver ? ' calendar__month-drop--over' : ''}`}>
      {children}
    </span>
  );
}

/** Shown while a task is held: drop it here to clear its deadline. */
function NoDeadlineDrop() {
  const { setNodeRef, isOver } = useDroppable({ id: NO_DEADLINE });
  return (
    <div ref={setNodeRef} className={`calendar__no-deadline${isOver ? ' calendar__no-deadline--over' : ''}`}>
      <Icon name="calendar" size={15} />
      <span>
        <b>{t('dnd.noDeadline')}</b>
        {t('dnd.noDeadlineHint')}
      </span>
    </div>
  );
}
