import Icon, { type IconName } from '../components/Icons';
import { CardView } from '../components/TaskCard';
import { t } from '../i18n';
import type { Course, Task } from '../types';
import { ISLAND } from './colors';
import { startJob, type JobKind } from './store';
import { IslandButton, IslandMessage } from './ui';

/**
 * After a destructive change (deleting a task, course, semester or link,
 * clearing the archive): the island opens on what was done (the card itself
 * for one task) with an Undo button. Ephemeral: `undo` is a callback.
 */

interface UndoState {
  icon: IconName;
  /** "Deleted task", "Deleted 4 archived tasks" */
  heading: string;
  /** Shown when there is no single task to show as a card. */
  message: string;
  task: Task | null;
  course: Course | null;
  /** Why it was deleted, when the user was asked. */
  reason: string;
  undo: () => void;
  expiresAt: number;
}

export const undoJob: JobKind<UndoState> = {
  id: 'undo',
  view: (s) => ({
    glyph: (
      <span className="island__badge">
        <Icon name={s.icon} size={13} />
      </span>
    ),
    text: t('undo.short'),
    textColor: ISLAND.text,
    color: ISLAND.red,
    label: `${s.heading}${s.task ? `: ${s.task.title}` : s.message ? `: ${s.message}` : ''}${s.reason ? `. ${t('undo.reason', { reason: s.reason })}` : ''}`,
    expiresAt: s.expiresAt,
  }),
  Expanded: ({ state: s, job }) => {
    const undo = () => {
      s.undo();
      job.end();
    };
    return (
      <div className="island__task">
        {s.task ? (
          <>
            <span className="island__message-heading">{s.heading}</span>
            <div className="island__task-row">
              <div className="island__task-card island__task-card--gone">
                <CardView task={s.task} course={s.course ?? undefined} />
              </div>
              <IslandButton label={t('undo.undo')} primary onClick={undo}>
                <Icon name="undo" size={22} />
              </IslandButton>
            </div>
            {s.reason && <span className="island__task-reason">{t('undo.reason', { reason: s.reason })}</span>}
          </>
        ) : (
          <div className="island__task-row">
            <IslandMessage heading={s.heading} message={s.message} />
            <IslandButton label={t('undo.undo')} primary onClick={undo}>
              <Icon name="undo" size={22} />
            </IslandButton>
          </div>
        )}
      </div>
    );
  },
};

export interface UndoNotice {
  heading: string;
  message?: string;
  icon?: IconName;
  task?: Task | null;
  course?: Course | null;
  reason?: string;
  undo: () => void;
  ms?: number;
}

/** Opens the island on a change that can be undone. */
export function notifyUndo({ heading, message = '', icon = 'trash', task = null, course = null, reason = '', undo, ms = 8000 }: UndoNotice) {
  return startJob(undoJob, { icon, heading, message, task, course, reason, undo, expiresAt: Date.now() + ms }, { show: 'expanded', ephemeral: true });
}
