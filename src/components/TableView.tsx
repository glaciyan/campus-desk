import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { STATUS_LABELS, type Course, type Task } from '../types';
import { deadlineState, formatDeadline, relativeDeadline } from '../lib/dates';
import { sortForTable } from '../lib/sort';
import Markdown from './Markdown';

interface Props {
  tasks: Task[];
  courseById: Map<string, Course>;
  onEdit: (task: Task) => void;
}

const DEFAULT_WIDTHS = [340, 150, 190, 130];
const MIN_WIDTHS = [160, 90, 120, 90];
const COL_GAP = 12;
const ROW_PADDING_LEFT = 14;
const STORAGE_KEY = 'study-kanban.table.v1';

function loadWidths(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.length === DEFAULT_WIDTHS.length &&
        parsed.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        return parsed.map((n, i) => Math.max(MIN_WIDTHS[i], Math.round(n)));
      }
    }
  } catch {
    // corrupted entry, fall back to defaults
  }
  return [...DEFAULT_WIDTHS];
}

export default function TableView({ tasks, courseById, onEdit }: Props) {
  const rows = sortForTable(tasks);
  const [widths, setWidths] = useState<number[]>(loadWidths);
  const [dragging, setDragging] = useState<'col' | 'total' | null>(null);
  const colDrag = useRef<{ index: number; startX: number; startWidth: number } | null>(null);
  const totalDrag = useRef<{ startX: number; startWidths: number[]; startTotal: number } | null>(
    null
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(widths));
    } catch {
      // storage unavailable, ignore
    }
  }, [widths]);

  const gridStyle = {
    gridTemplateColumns: `${widths[0]}px ${widths[1]}px ${widths[2]}px ${widths[3]}px`,
    ...separatorStyle(),
  } as CSSProperties;

  // Full-height 1px separator lines between columns, centered in the grid
  // gaps. Computed here because the column widths only exist at runtime.
  function separatorStyle() {
    const bounds = [0, 1, 2].map((i) => {
      let x = ROW_PADDING_LEFT;
      for (let k = 0; k <= i; k++) x += widths[k] + COL_GAP;
      return x - COL_GAP / 2;
    });
    return {
      backgroundImage: bounds
        .map(() => 'linear-gradient(var(--border), var(--border))')
        .join(', '),
      backgroundSize: bounds.map(() => '1px 100%').join(', '),
      backgroundPosition: bounds.map((x) => `${x}px 0`).join(', '),
      backgroundRepeat: 'no-repeat',
    };
  }

  // --- column resize ---

  const onColDown = (e: ReactPointerEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    colDrag.current = { index, startX: e.clientX, startWidth: widths[index] };
    setDragging('col');
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onColMove = (e: ReactPointerEvent) => {
    const d = colDrag.current;
    if (!d) return;
    const delta = e.clientX - d.startX;
    setWidths((w) => {
      const next = [...w];
      next[d.index] = Math.max(MIN_WIDTHS[d.index], Math.round(d.startWidth + delta));
      return next;
    });
  };

  const onColUp = (e: ReactPointerEvent) => {
    colDrag.current = null;
    setDragging(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // pointer already released
    }
  };

  // --- total width resize (scales all columns proportionally) ---

  const onTotalDown = (e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startWidths = [...widths];
    totalDrag.current = {
      startX: e.clientX,
      startWidths,
      startTotal: startWidths.reduce((a, b) => a + b, 0),
    };
    setDragging('total');
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onTotalMove = (e: ReactPointerEvent) => {
    const d = totalDrag.current;
    if (!d) return;
    const delta = e.clientX - d.startX;
    const minTotal = MIN_WIDTHS.reduce((a, b) => a + b, 0);
    const targetTotal = Math.max(minTotal, d.startTotal + delta);
    const scale = targetTotal / d.startTotal;
    setWidths(d.startWidths.map((w, i) => Math.max(MIN_WIDTHS[i], Math.round(w * scale))));
  };

  const onTotalUp = (e: ReactPointerEvent) => {
    totalDrag.current = null;
    setDragging(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // pointer already released
    }
  };

  const resizeProps = (index: number, extraClass = '') => ({
    className: `table__resize${dragging === 'col' ? ' table__resize--active' : ''}${
      extraClass ? ` ${extraClass}` : ''
    }`,
    onPointerDown: (e: ReactPointerEvent) => onColDown(e, index),
    onPointerMove: onColMove,
    onPointerUp: onColUp,
    onPointerCancel: onColUp,
  });

  return (
    <div className="tablewrap">
      <div className="table">
        <div className="table__head" style={gridStyle}>
          <span>Task</span>
          <span>
            Course
            <span {...resizeProps(0)} />
          </span>
          <span>
            Deadline
            <span {...resizeProps(1)} />
          </span>
          <span>
            Status
            <span {...resizeProps(2)} />
            <span {...resizeProps(3, 'table__resize--right')} />
          </span>
        </div>

        {rows.map((task) => {
          const course = courseById.get(task.courseId);
          const state = deadlineState(task.deadline, task.status);
          return (
            <div
              key={task.id}
              className="table__row"
              style={gridStyle}
              data-status={task.status}
              onClick={() => onEdit(task)}
            >
              <div className="table__task">
                <span className="table__title">{task.title}</span>
                {task.description && (
                  <span className="table__desc">
                    <Markdown text={task.description} />
                  </span>
                )}
              </div>
              {course ? (
                <span
                  className="card__course"
                  style={{ '--course-color': course.color } as CSSProperties}
                >
                  {course.name}
                </span>
              ) : (
                <span className="table__muted">&mdash;</span>
              )}
              {task.deadline ? (
                <span className="table__deadline" data-deadline={state}>
                  {formatDeadline(task.deadline)}
                  <span className="table__deadline-rel">{relativeDeadline(task.deadline)}</span>
                </span>
              ) : (
                <span className="table__muted">&mdash;</span>
              )}
              <span className="table__status">
                <span className="table__status-dot" />
                {STATUS_LABELS[task.status]}
              </span>
            </div>
          );
        })}

        {rows.length === 0 && (
          <p className="table__empty">No tasks match the current filters.</p>
        )}

        <div
          className={`table__resize-total${dragging === 'total' ? ' table__resize-total--active' : ''}`}
          onPointerDown={onTotalDown}
          onPointerMove={onTotalMove}
          onPointerUp={onTotalUp}
          onPointerCancel={onTotalUp}
        />
      </div>
    </div>
  );
}
