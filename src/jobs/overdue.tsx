import { useEffect } from 'react';
import Icon from '../components/Icons';
import { t } from '../i18n';
import { inDays } from '../lib/dateParse';
import { deadlineState, relativeDeadline, type DeadlineState } from '../lib/dates';
import { byDeadline } from '../lib/sort';
import { storageGet, storageReadable, storageSet } from '../lib/storage';
import type { Task } from '../types';
import { ISLAND } from './colors';
import { startJob, useJobApp, type JobKind } from './store';
import { IslandButton, IslandButtons } from './ui';
import Dot from '../components/Dot';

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
  if (overdue && soon) return t('overdue.both', { late: overdue, soon });
  return overdue ? t('overdue.onlyLate', { count: overdue }) : t('overdue.onlySoon', { count: soon });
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
      text: s.overdue.length ? t('overdue.late', { count: s.overdue.length }) : t('overdue.soon', { count: s.soon.length }),
      textColor: color,
      color,
      label: summary(s.overdue.length, s.soon.length),
      expiresAt: s.expiresAt,
    };
  },
  Expanded: function OverdueExpanded({ state: s, job }) {
    const app = useJobApp();
    const open = (ids: string[]) => ids.flatMap((id) => app.tasks.filter((task) => task.id === id && task.status !== 'done' && task.status !== 'old'));
    const overdue = open(s.overdue);
    const tasks = [...overdue, ...open(s.soon)];
    const more = tasks.length - LISTED;
    const backlog = tasks.filter((task) => task.status === 'backlog');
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
                      {task.status === 'backlog' && <span className="island__focus-tag">{t('overdue.backlogTag')}</span>}
                    </span>
                    <span className={`island__focus-course ${late ? 'island__focus-course--late' : 'island__focus-course--soon'}`}>
                      {relativeDeadline(task.deadline)}
                    </span>
                  </button>
                </li>
              );
            })}
            {more > 0 && <li className="island__list-more">{t('overdue.more', { count: more })}</li>}
          </ul>
          <IslandButtons>
            {backlog.length > 0 && (
              <IslandButton
                label={t('overdue.pull', { count: backlog.length })}
                primary={overdue.length === 0}
                onClick={() => {
                  app.pullToTodo(backlog.map((task) => task.id));
                  job.end();
                }}
              >
                <Icon name="kanban" size={20} />
              </IslandButton>
            )}
            {overdue.length > 0 && (
              <IslandButton
                label={t('overdue.postpone', { count: overdue.length })}
                primary
                onClick={() => {
                  app.setDeadlines(
                    overdue.map((task) => task.id),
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
      const by = (state: DeadlineState) => tasks.filter((task) => deadlineState(task.deadline, task.status) === state).sort(byDeadline);
      const late = by('overdue');
      const soon = by('soon');
      if (late.length === 0 && soon.length === 0) return;
      storageSet(key, today); // Without storage it may nudge again next time; harmless.
      startJob(
        overdueJob,
        { overdue: late.map((task) => task.id), soon: soon.map((task) => task.id), expiresAt: Date.now() + NUDGE_MS },
        { show: 'expanded', ephemeral: true }
      );
    }, NUDGE_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner]);
}
