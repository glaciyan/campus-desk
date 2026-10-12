import Icon from '../components/Icons';
import { formatClock } from '../lib/duration';
import { useJobApp, type JobKind } from './store';
import { left, PauseIcon, pausedText, PlayIcon, StopIcon, TimerGlyph, timeText } from './timer';
import { IslandButton, IslandButtons, IslandClock } from './ui';

/**
 * A focus session on one task (`focus` in the search bar): a countdown like
 * the timer, in the course's colour, with the task under the clock and a
 * button to mark it done. When it runs out the island opens by itself and
 * asks what's next (done, 5 more minutes, stop). The state keeps only the
 * task id; the title comes from the app (useJobApp), so it never lands in
 * sessionStorage.
 */

export interface FocusState {
  taskId: string;
  /** The course colour when it started (just a colour). */
  color: string;
  duration: number;
  endsAt: number;
  pausedLeft: number | null;
}

export const FOCUS_PURPLE = '#bf5af2';
const FIVE_MIN = 5 * 60_000;

export const focusState = (taskId: string, ms: number, color: string, now = Date.now()): FocusState => ({
  taskId,
  color,
  duration: ms,
  endsAt: now + ms,
  pausedLeft: null,
});

export const focusJob: JobKind<FocusState> = {
  id: 'focus',
  view(s, now) {
    const rest = left(s, now);
    const paused = s.pausedLeft !== null;
    if (!paused && rest <= 0) {
      return {
        glyph: <TimerGlyph fraction={0} paused={false} accent={s.color} />,
        text: 'Done',
        textColor: s.color,
        color: s.color,
        label: 'Focus session over',
        finished: true,
        expandOnFinish: true,
      };
    }
    return {
      glyph: <TimerGlyph fraction={rest / s.duration} paused={paused} accent={s.color} />,
      text: timeText(rest),
      textColor: paused ? pausedText(s.color) : s.color,
      color: s.color,
      label: `Focus, ${paused ? 'paused, ' : ''}${formatClock(rest)} left`,
      ticking: !paused,
    };
  },
  Expanded: function FocusExpanded({ state: s, now, job }) {
    const app = useJobApp();
    const task = app.tasks.find((t) => t.id === s.taskId);
    const course = task && app.courseById.get(task.courseId);
    const rest = left(s, now);
    const paused = s.pausedLeft !== null;
    const done = !paused && rest <= 0;
    const markDone = () => {
      if (task) app.updateTask(task.id, { status: 'done' });
      job.end();
    };
    return (
      <div className="island__focus">
        <div className="island__focus-row">
          <IslandButtons>
            {done ? (
              <IslandButton label="Five more minutes" primary onClick={() => job.update({ ...s, endsAt: Date.now() + FIVE_MIN, duration: FIVE_MIN })}>
                <Icon name="plus" size={22} />
              </IslandButton>
            ) : paused ? (
              <IslandButton
                label="Resume"
                primary
                onClick={() => job.update({ ...s, endsAt: Date.now() + (s.pausedLeft ?? 0), pausedLeft: null })}
              >
                <PlayIcon color={s.color} />
              </IslandButton>
            ) : (
              <IslandButton label="Pause" primary onClick={() => job.update({ ...s, pausedLeft: left(s, Date.now()) })}>
                <PauseIcon color={s.color} />
              </IslandButton>
            )}
            {task && task.status !== 'done' && (
              <IslandButton label="Mark the task done" onClick={markDone}>
                <Icon name="check" size={22} />
              </IslandButton>
            )}
            <IslandButton label="Stop focus" onClick={job.end}>
              <StopIcon />
            </IslandButton>
          </IslandButtons>
          <IslandClock
            heading={done ? 'Time’s up' : paused ? 'Paused' : 'Focus'}
            value={done ? '00:00' : timeText(rest)}
            dim={paused}
          />
        </div>
        {task && (
          <button type="button" className="island__focus-task" onClick={() => app.openTask(task)}>
            {course && <span className="island__focus-dot" style={{ background: course.color }} />}
            <span className="island__focus-title">{task.title}</span>
            {course && <span className="island__focus-course">{course.name}</span>}
          </button>
        )}
      </div>
    );
  },
};
