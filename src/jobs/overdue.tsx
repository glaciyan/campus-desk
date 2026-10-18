import { useEffect } from 'react';
import Icon from '../components/Icons';
import { inDays } from '../lib/dateParse';
import { deadlineState, relativeDeadline, type DeadlineState } from '../lib/dates';
import { byDeadline } from '../lib/sort';
import { storageGet, storageReadable, storageSet } from '../lib/storage';
import type { Task } from '../types';
import { ISLAND } from './colors';
import { startJob, useJobApp, type JobKind } from './store';
import { IslandButton, IslandButtons } from './ui';
import Dot from '../components/Dot';
import { plural } from '../lib/text';

/**
 * Once a day, after unlocking with tasks whose cards are red (overdue) or
 * orange (due soon, lib/dates.ts): the island opens on them, overdue first,
 * each one opens on click, and one button moves the overdue ones to tomorrow
 * (with an undo notice). Backlog cards count too, marked as such, with a
 * button that pulls them to To do (undo as well). Nothing moves by itself.
 * Ephemeral; only ids in the state.
 */

interface OverdueState {
  overdue: string[];
  /** Due soon: the cards the board shows orange. */
  soon: string[];
  expiresAt: number;
}

const LISTED = 3;

/** "1 overdue, 2 due soon" */
function summary(overdue: number, soon: number): string {
  const parts = [overdue && `${overdue} overdue`, soon && `${soon} due soon`].filter(Boolean);
  return parts.length === 2 ? parts.join(', ') : overdue ? `${plural(overdue, 'task')} overdue` : `${plural(soon, 'task')} due soon`;
}

export const overdueJob: JobKind<OverdueState> = {
  id: 'overdue',
  view: (s) => {
    const color = s.overdue.length ? ISLAND.red : ISLAND.amber;
    return {
      glyph: (
        <span className="island__badge">
          <Icon name="alert" size={13} />
        </span>
      ),
      text: s.overdue.length ? `${s.overdue.length} late` : `${s.soon.length} soon`,
      textColor: color,
      color,
      label: summary(s.overdue.length, s.soon.length),
      expiresAt: s.expiresAt,
    };
  },
  Expanded: function OverdueExpanded({ state: s, job }) {
    const app = useJobApp();
    const open = (ids: string[]) => ids.flatMap((id) => app.tasks.filter((t) => t.id === id && t.status !== 'done' && t.status !== 'old'));
    const overdue = open(s.overdue);
    const tasks = [...overdue, ...open(s.soon)];
    const more = tasks.length - LISTED;
    const backlog = tasks.filter((t) => t.status === 'backlog');
    return (
      <div className="island__task">
        <span className="island__message-heading">{summary(overdue.length, tasks.length - overdue.length)}</span>
        <div className="island__task-row">
          <ul className="island__list">
            {tasks.slice(0, LISTED).map((task) => {
              const course = app.courseById.get(task.courseId);
              const late = overdue.includes(task);
              return (
                <li key={task.id}>
                  <button type="button" className="island__focus-task" onClick={() => app.openTask(task)}>
                    {course && <Dot size="sm" color={course.color} />}
                    <span className="island__focus-title truncate">
                      {task.title}
                      {task.status === 'backlog' && <span className="island__focus-tag"> · backlog</span>}
                    </span>
                    <span className={`island__focus-course ${late ? 'island__focus-course--late' : 'island__focus-course--soon'}`}>
                      {relativeDeadline(task.deadline)}
                    </span>
                  </button>
                </li>
              );
            })}
            {more > 0 && <li className="island__list-more">and {more} more</li>}
          </ul>
          <IslandButtons>
            {backlog.length > 0 && (
              <IslandButton
                label={`Pull ${backlog.length === 1 ? 'the backlog task' : `the ${backlog.length} backlog tasks`} to To do`}
                primary={overdue.length === 0}
                onClick={() => {
                  app.pullToTodo(backlog.map((t) => t.id));
                  job.end();
                }}
              >
                <Icon name="kanban" size={20} />
              </IslandButton>
            )}
            {overdue.length > 0 && (
              <IslandButton
                label={`Move the ${overdue.length === 1 ? 'overdue task' : `${overdue.length} overdue tasks`} to tomorrow`}
                primary
                onClick={() => {
                  app.setDeadlines(
                    overdue.map((t) => t.id),
                    inDays(1)
                  );
                  job.end();
                }}
              >
                <Icon name="arrow-right" size={22} />
              </IslandButton>
            )}
          </IslandButtons>
        </div>
      </div>
    );
  },
};

const NUDGE_KEY = 'study-kanban.nudge.';
const NUDGE_DELAY_MS = 1500;
const NUDGE_MS = 12000;

/** Once a day per account (`owner`), a moment after unlocking, the island lists the red and orange cards of `tasks`. */
export function useDeadlineNudge(owner: string, tasks: Task[]) {
  useEffect(() => {
    const key = `${NUDGE_KEY}${owner}`;
    const today = inDays(0);
    // Without readable storage it would nudge on every unlock, so it stays quiet.
    if (!storageReadable() || storageGet(key) === today) return;
    const timer = setTimeout(() => {
      const by = (state: DeadlineState) => tasks.filter((t) => deadlineState(t.deadline, t.status) === state).sort(byDeadline);
      const late = by('overdue');
      const soon = by('soon');
      if (late.length === 0 && soon.length === 0) return;
      storageSet(key, today); // Without storage it may nudge again next time; harmless.
      startJob(
        overdueJob,
        { overdue: late.map((t) => t.id), soon: soon.map((t) => t.id), expiresAt: Date.now() + NUDGE_MS },
        { show: 'expanded', ephemeral: true }
      );
    }, NUDGE_DELAY_MS);
    return () => clearTimeout(timer);
    // Once per unlock: later task changes do not nudge again.
  }, [owner]);
}
