import Icon from '../components/Icons';
import { t } from '../i18n';
import { formatClock } from '../lib/duration';
import { ISLAND } from './colors';
import { useJobApp, type JobKind } from './store';
import { pausedText, TimerGlyph, timeText } from './timer';
import { IslandButton, IslandButtons, IslandClock } from './ui';
import Dot from '../components/Dot';

/**
 * A pomodoro on one task (`focus` in the search bar): work time, then pause
 * time, over and over until stopped. Work runs in the course's colour, the
 * pause in a calm colour of its own (BREAK_COLOR, not in the course palette).
 * The phase is derived from the clock, so nothing has to tick over at the
 * boundary: `origin` is when the cycle (work + pause) started, shifted forward
 * by the time spent paused. The state keeps only the task id; the title comes
 * from the app (useJobApp), so it never lands in sessionStorage.
 */

export interface FocusState {
  taskId: string;
  /** The course colour when it started (just a colour). */
  color: string;
  /** Work and pause lengths in ms. */
  work: number;
  pause: number;
  /** Start of the current cycle, as if it had never been paused. */
  origin: number;
  /** Time into the cycle while paused, else null. */
  pausedAt: number | null;
}

export const FOCUS_PURPLE = ISLAND.purple;
/** Sage green for the pause; no course colour is this soft. */
export const BREAK_COLOR = ISLAND.sage;

export const focusState = (taskId: string, work: number, pause: number, color: string, now = Date.now()): FocusState => ({
  taskId,
  color,
  work,
  pause,
  origin: now,
  pausedAt: null,
});

interface Phase {
  working: boolean;
  /** Time left in this phase. */
  rest: number;
  length: number;
  /** Completed phases, so a cue changes at every switch. */
  index: number;
}

function phaseOf(s: FocusState, now: number): Phase {
  const cycle = s.work + s.pause;
  const t = Math.max(0, s.pausedAt ?? now - s.origin);
  const index = Math.floor(t / cycle) * 2;
  const into = t % cycle;
  return into < s.work
    ? { working: true, rest: s.work - into, length: s.work, index }
    : { working: false, rest: cycle - into, length: s.pause, index: index + 1 };
}

const phaseName = (ph: Phase) => (ph.working ? t('focus.work') : t('focus.break'));

const resume = (s: FocusState): FocusState => ({ ...s, origin: Date.now() - (s.pausedAt ?? 0), pausedAt: null });
const hold = (s: FocusState): FocusState => ({ ...s, pausedAt: Date.now() - s.origin });

export const focusJob: JobKind<FocusState> = {
  id: 'focus',
  view(s, now) {
    const ph = phaseOf(s, now);
    const paused = s.pausedAt !== null;
    const accent = ph.working ? s.color : BREAK_COLOR;
    return {
      glyph: <TimerGlyph fraction={ph.rest / ph.length} paused={paused} accent={accent} />,
      text: timeText(ph.rest),
      textColor: paused ? pausedText(accent) : accent,
      color: accent,
      label: t(paused ? 'focus.pausedLeftLabel' : 'focus.leftLabel', { phase: phaseName(ph), clock: formatClock(ph.rest) }),
      ticking: !paused,
      cue: `${ph.working ? 'work' : 'break'}:${ph.index}`,
      // now + rest is the phase boundary itself, so it stays put between renders.
      nextChime: paused ? undefined : { at: now + ph.rest, sound: ph.working ? 'break' : 'work' },
    };
  },
  Expanded: function FocusExpanded({ state: s, now, job }) {
    const app = useJobApp();
    const task = app.tasks.find((candidate) => candidate.id === s.taskId);
    const course = task && app.courseById.get(task.courseId);
    const ph = phaseOf(s, now);
    const paused = s.pausedAt !== null;
    const markDone = () => {
      if (task) app.updateTask(task.id, { status: 'done' });
      job.end();
    };
    return (
      <div className="island__focus">
        <div className="island__focus-row">
          <IslandButtons>
            {paused ? (
              <IslandButton label={t('focus.resume')} primary onClick={() => job.update(resume(s))}>
                <Icon name="play" size={22} solid />
              </IslandButton>
            ) : (
              <IslandButton label={t('focus.pause')} primary onClick={() => job.update(hold(s))}>
                <Icon name="pause" size={22} solid />
              </IslandButton>
            )}
            {task && task.status !== 'done' && (
              <IslandButton label={t('focus.markDone')} onClick={markDone}>
                <Icon name="check" size={22} />
              </IslandButton>
            )}
            <IslandButton label={t('focus.stop')} onClick={job.end}>
              <Icon name="x" size={22} />
            </IslandButton>
          </IslandButtons>
          <IslandClock heading={paused ? t('focus.pausedHeading', { phase: phaseName(ph) }) : phaseName(ph)} value={timeText(ph.rest)} dim={paused} />
        </div>
        {task && (
          <button type="button" className="island__focus-task" onClick={() => app.openTask(task)}>
            {course && <Dot size="sm" color={course.color} />}
            <span className="island__focus-title truncate">{task.title}</span>
            {course && <span className="island__focus-course">{course.name}</span>}
          </button>
        )}
      </div>
    );
  },
};
