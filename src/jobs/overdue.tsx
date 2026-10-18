import Icon from '../components/Icons';
import { inDays } from '../lib/dateParse';
import { relativeDeadline } from '../lib/dates';
import { startJob, useJobApp, type JobKind } from './store';
import { IslandButton, IslandButtons } from './ui';

/**
 * Once a day, after unlocking with tasks whose cards are red (overdue) or
 * orange (due soon, lib/dates.ts): the island opens on them, overdue first,
 * each one opens on click, and one button moves the overdue ones to tomorrow
 * (with an undo notice). Backlog cards count too, marked as such, with a
 * button that pulls them to To do (undo as well). Nothing moves by itself.
 * Ephemeral; only ids in the state.
 */

export interface OverdueState {
  overdue: string[];
  /** Due soon: the cards the board shows orange. */
  soon: string[];
  expiresAt: number;
}

const RED = '#ff6961';
const AMBER = '#ffb340';
const LISTED = 3;

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** "1 overdue, 2 due soon" */
function summary(overdue: number, soon: number): string {
  const parts = [overdue && `${overdue} overdue`, soon && `${soon} due soon`].filter(Boolean);
  return parts.length === 2 ? parts.join(', ') : overdue ? `${plural(overdue, 'task')} overdue` : `${plural(soon, 'task')} due soon`;
}

export const overdueJob: JobKind<OverdueState> = {
  id: 'overdue',
  view: (s) => {
    const color = s.overdue.length ? RED : AMBER;
    return {
      glyph: (
        <span className="island__badge" style={{ color }}>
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
                    {course && <span className="island__focus-dot" style={{ background: course.color }} />}
                    <span className="island__focus-title">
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

export function nudgeDeadlines(overdue: string[], soon: string[], ms = 12000) {
  return startJob(overdueJob, { overdue, soon, expiresAt: Date.now() + ms }, { show: 'expanded', ephemeral: true });
}
