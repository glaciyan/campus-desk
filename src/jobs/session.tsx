import Icon from '../components/Icons';
import type { LectureKind } from '../types';
import { KIND_LABELS } from '../lib/timetable';
import { startJob, type JobKind } from './store';
import { IslandButton, IslandButtons } from './ui';

/**
 * The next session, 30 minutes ahead ("DB in 30 min · F 033"): folded, with
 * a countdown, gone when the session starts. A changed room is highlighted.
 * Fires only while the app is open (Workspace schedules it); ephemeral, so
 * names and rooms never reach sessionStorage.
 */

export interface SessionNudgeState {
  /** The occurrence key, `lectureId@plannedDate`. */
  key: string;
  kind: LectureKind;
  name: string;
  short: string;
  start: string;
  end: string;
  startsAt: number;
  room: string;
  plannedRoom: string;
  note: string;
  color: string;
}

const ROOM_CHANGED = '#ffb340';

const minutesLeft = (s: SessionNudgeState, now: number) => Math.max(0, Math.ceil((s.startsAt - now) / 60_000));

const roomChanged = (s: SessionNudgeState) => s.room !== s.plannedRoom;

export const sessionJob: JobKind<SessionNudgeState> = {
  id: 'session',
  view: (s, now) => {
    const m = minutesLeft(s, now);
    return {
      glyph: (
        <span className="island__badge" style={{ color: s.color }}>
          <Icon name="calendar" size={13} />
        </span>
      ),
      text: `${s.short.slice(0, 4)} ${m}m`,
      textColor: roomChanged(s) ? ROOM_CHANGED : s.color,
      color: s.color,
      label: `${s.name} in ${m} min${s.room ? ` · ${s.room}${roomChanged(s) ? ' (room changed)' : ''}` : ''}`,
      ticking: true,
      expiresAt: s.startsAt,
    };
  },
  Expanded: function SessionExpanded({ state: s, now, job }) {
    const m = minutesLeft(s, now);
    return (
      <>
        <div className="island__message">
          <span className="island__message-heading">
            {KIND_LABELS[s.kind]} in {m} min
          </span>
          <span className="island__message-text">
            {s.name} · {s.start}–{s.end}
          </span>
          {(s.room || s.note) && (
            <span className="island__session-meta">
              {s.room && (
                <span className={roomChanged(s) ? 'island__session-room--changed' : undefined}>
                  {s.room}
                  {roomChanged(s) && s.plannedRoom && ` (was ${s.plannedRoom})`}
                </span>
              )}
              {s.room && s.note && ' · '}
              {s.note}
            </span>
          )}
        </div>
        <IslandButtons>
          <IslandButton label="Dismiss" onClick={job.end}>
            <Icon name="x" size={22} />
          </IslandButton>
        </IslandButtons>
      </>
    );
  },
};

/** Shows the folded nudge for a session about to start. */
export function nudgeSession(state: SessionNudgeState) {
  return startJob(sessionJob, state, { show: 'folded', ephemeral: true });
}
