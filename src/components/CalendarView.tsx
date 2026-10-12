import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import type { Course, Task } from '../types';
import { sortForTable } from '../lib/sort';
import { CardView } from './TaskCard';
import Icon from './Icons';
import { cardSound, primeCardSounds } from '../lib/chime';

interface Props {
  tasks: Task[];
  courseById: Map<string, Course>;
  onEdit: (task: Task) => void;
  onMoveDeadline: (taskId: string, deadline: string) => void;
  onAddTask: (deadline: string) => void;
  onDraggingChange?: (dragging: boolean) => void;
}

type DragKind = 'chip' | 'card';
type DragData = { taskId: string; kind: DragKind };

const DAY_MS = 86_400_000;
const GRID_GAP = 7;
// Day cell geometry (px), kept in sync with .calendar__day in index.css.
const CELL_PADDING = 7;
const NUM_HEIGHT = 28;
const ROW_GAP = 3;
const CHIP_HEIGHT = 25;

const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (key: string) => new Date(`${key}T00:00:00`);

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysFromToday(date: Date): number {
  return Math.round((date.getTime() - startOfToday().getTime()) / DAY_MS);
}

function relativeDay(date: Date): string {
  const days = daysFromToday(date);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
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
  const tasks = `${count} task${count === 1 ? '' : 's'}`;
  if (daysFromToday(date) < 0) return `${tasks} ${count === 1 ? 'was' : 'were'} due ${rel}`;
  return `${tasks} due ${rel}`;
}

// Weekday headers, Monday first, in the browser's locale.
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'short' })
);

export default function CalendarView({
  tasks,
  courseById,
  onEdit,
  onMoveDeadline,
  onAddTask,
  onDraggingChange = () => {},
}: Props) {
  const todayKey = dateKey(startOfToday());
  const [month, setMonth] = useState(() => {
    const t = startOfToday();
    return { y: t.getFullYear(), m: t.getMonth() };
  });
  const [selected, setSelected] = useState(todayKey);
  const [active, setActive] = useState<DragData | null>(null);
  const [rows, setRows] = useState(3);
  const gridRef = useRef<HTMLDivElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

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
    setSelected(dateKey(d));
    if (d.getMonth() !== month.m) setMonth({ y: d.getFullYear(), m: d.getMonth() });
  };

  const onDragStart = (event: DragStartEvent) => {
    onDraggingChange(true);
    cardSound('pick');
    setActive(event.active.data.current as DragData);
  };

  const onDragEnd = (event: DragEndEvent) => {
    onDraggingChange(false);
    cardSound('drop');
    setActive(null);
    const { over } = event;
    const data = event.active.data.current as DragData | undefined;
    if (!over || !data) return;
    const task = byId.get(data.taskId);
    const target = String(over.id);
    if (task && task.deadline !== target) onMoveDeadline(task.id, target);
  };

  const onDragCancel = () => {
    onDraggingChange(false);
    cardSound('drop');
    setActive(null);
  };

  const selectedDate = fromKey(selected);
  const selectedTasks = tasksByDay.get(selected) ?? [];
  const activeTask = active ? byId.get(active.taskId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <div className="calendar" onPointerDownCapture={primeCardSounds}>
        <section className="calendar__main">
          <div className="calendar__head">
            <h2 className="calendar__month">
              {first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </h2>
            <div className="calendar__nav">
              <button type="button" className="btn" onClick={goToday}>
                Today
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
              >
                <Icon name="chevron-left" />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
              >
                <Icon name="chevron-right" />
              </button>
            </div>
          </div>

          <div className="calendar__scroll">
            <div className="calendar__grid" ref={gridRef}>
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="calendar__weekday">
                  {wd}
                </div>
              ))}
              {cells.map((d) => {
                const key = dateKey(d);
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
              {selectedDate.toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </h2>
            <p>{daySummary(selectedTasks.length, selectedDate)}</p>
          </div>
          {selectedTasks.map((t) => (
            <DraggableCard
              key={t.id}
              task={t}
              course={courseById.get(t.courseId)}
              onEdit={onEdit}
            />
          ))}
          {selectedTasks.length === 0 && (
            <p className="calendar__empty">No tasks due on this day.</p>
          )}
        </aside>
      </div>

      <DragOverlay>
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
        aria-label={`${date.toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        })}, ${tasks.length} task${tasks.length === 1 ? '' : 's'}`}
        onClick={onPick}
      />
      <span className="calendar__num">{date.getDate()}</span>
      <button
        type="button"
        className="calendar__add"
        aria-label={`Add task on ${date.toLocaleDateString(undefined, {
          month: 'long',
          day: 'numeric',
        })}`}
        title="Add task"
        onClick={onAdd}
      >
        <Icon name="plus" size={15} />
      </button>
      {shown.map((t) => (
        <DraggableChip key={t.id} task={t} course={courseById.get(t.courseId)} onPick={onPick} />
      ))}
      {hidden > 0 && <span className="calendar__more">+{hidden} more</span>}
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
      style={course ? ({ '--course-color': course.color } as CSSProperties) : undefined}
    >
      <span className="calendar__chip-dot" />
      <span className="calendar__chip-title">{task.title}</span>
    </span>
  );
}

function DraggableChip({ task, course, onPick }: ChipProps & { onPick: () => void }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `chip:${task.id}`,
    data: { taskId: task.id, kind: 'chip' } satisfies DragData,
  });
  return (
    <span
      ref={setNodeRef}
      className={`calendar__chip-slot${isDragging ? ' calendar__chip-slot--dragging' : ''}`}
      onClick={onPick}
      {...listeners}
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
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `card:${task.id}`,
    data: { taskId: task.id, kind: 'card' } satisfies DragData,
  });
  return (
    <div
      ref={setNodeRef}
      className={`card-slot${isDragging ? ' card-slot--dragging' : ''}`}
      {...listeners}
    >
      <CardView task={task} course={course} onEdit={onEdit} />
    </div>
  );
}
