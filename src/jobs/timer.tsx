import { ALARM_MS } from '../lib/chime';
import { formatClock } from '../lib/duration';
import type { JobKind } from './store';
import { IslandButton, IslandButtons, IslandClock } from './ui';

/** A countdown. Running: `endsAt` is when it rings. Paused: `pausedLeft` holds what is left. */
export interface TimerState {
  label: string;
  /** Total length, for the ring and Restart. */
  duration: number;
  endsAt: number;
  pausedLeft: number | null;
}

export const TIMER_ACCENT = '#ff9f0a';
const PAUSED_RING = '#6b6b6b';
export const pausedText = (accent: string) => `color-mix(in srgb, ${accent} 70%, #0a0a0a)`;
/** Circumference of the ring (r = 8). */
const RING = 50.27;

export const timerState = (ms: number, label: string, now = Date.now()): TimerState => ({
  label: label.trim(),
  duration: ms,
  endsAt: now + ms,
  pausedLeft: null,
});

/** What is left of a countdown (`endsAt` running, `pausedLeft` paused). */
export const left = (s: Pick<TimerState, 'endsAt' | 'pausedLeft'>, now: number) => s.pausedLeft ?? Math.max(0, s.endsAt - now);

/** A stopwatch whose face is the progress ring; paused, the hand turns into pause bars. */
export function TimerGlyph({ fraction, paused, accent = TIMER_ACCENT }: { fraction: number; paused: boolean; accent?: string }) {
  const color = paused ? PAUSED_RING : accent;
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <line x1="10" y1="2.5" x2="14" y2="2.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <line x1="12" y1="2.5" x2="12" y2="4.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="13.5" r="8" stroke="#2c2c2c" strokeWidth="2" />
      <circle
        className="timer-glyph__ring"
        cx="12"
        cy="13.5"
        r="8"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={RING}
        strokeDashoffset={(RING * (1 - fraction)).toFixed(2)}
        transform="rotate(-90 12 13.5)"
      />
      <line x1="12" y1="13.5" x2="12" y2="9.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" opacity={paused ? 0 : 1} />
      <rect x="9.6" y="10.6" width="1.7" height="5.8" rx="0.6" fill="#a3a3a3" opacity={paused ? 1 : 0} />
      <rect x="12.7" y="10.6" width="1.7" height="5.8" rx="0.6" fill="#a3a3a3" opacity={paused ? 1 : 0} />
    </svg>
  );
}

export const PauseIcon = ({ color = TIMER_ACCENT }: { color?: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="5.5" y="4" width="4.4" height="16" rx="1.6" fill={color} />
    <rect x="14.1" y="4" width="4.4" height="16" rx="1.6" fill={color} />
  </svg>
);

export const PlayIcon = ({ color = TIMER_ACCENT }: { color?: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7.5 4.6 L19.5 12 L7.5 19.4 Z" fill={color} stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

export const StopIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f2f2f2" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <path d="M5 5l14 14M19 5 5 19" />
  </svg>
);

/** "05:00", "14:52", "1:02:03" */
export const timeText = (ms: number) => {
  const t = formatClock(ms);
  return t.length === 4 ? `0${t}` : t;
};

export const timerJob: JobKind<TimerState> = {
  id: 'timer',
  view(s, now) {
    const rest = left(s, now);
    const paused = s.pausedLeft !== null;
    const name = s.label ? `Timer “${s.label}”` : 'Timer';
    // Done: it opens and rings until dismissed (only its own buttons), or ALARM_MS after the end.
    if (!paused && rest <= 0) {
      return {
        glyph: <TimerGlyph fraction={0} paused={false} />,
        text: 'Done',
        textColor: TIMER_ACCENT,
        color: TIMER_ACCENT,
        label: `${name}, done`,
        finished: true,
        expandOnFinish: true,
        holds: true,
        expiresAt: s.endsAt + ALARM_MS,
        nextChime: { at: s.endsAt, sound: 'alarm' },
      };
    }
    return {
      glyph: <TimerGlyph fraction={rest / s.duration} paused={paused} />,
      text: timeText(rest),
      textColor: paused ? pausedText(TIMER_ACCENT) : TIMER_ACCENT,
      color: TIMER_ACCENT,
      label: `${name}, ${paused ? 'paused, ' : ''}${formatClock(rest)} left`,
      ticking: !paused,
      nextChime: paused ? undefined : { at: s.endsAt, sound: 'alarm' },
    };
  },
  /** Pause/resume (restart once done) and stop on the left, the time in large on the right. */
  Expanded({ state: s, now, job }) {
    const rest = left(s, now);
    const paused = s.pausedLeft !== null;
    const done = !paused && rest <= 0;
    return (
      <>
        <IslandButtons>
          {done ? (
            <IslandButton label="Restart timer" primary onClick={() => job.update({ ...s, endsAt: Date.now() + s.duration })}>
              <PlayIcon />
            </IslandButton>
          ) : paused ? (
            <IslandButton
              label="Resume timer"
              primary
              onClick={() => job.update({ ...s, endsAt: Date.now() + (s.pausedLeft ?? 0), pausedLeft: null })}
            >
              <PlayIcon />
            </IslandButton>
          ) : (
            <IslandButton label="Pause timer" primary onClick={() => job.update({ ...s, pausedLeft: left(s, Date.now()) })}>
              <PauseIcon />
            </IslandButton>
          )}
          <IslandButton label={done ? 'Dismiss' : 'Stop timer'} onClick={job.end}>
            <StopIcon />
          </IslandButton>
        </IslandButtons>
        <IslandClock heading={done ? 'Done' : paused ? 'Paused' : s.label || 'Timer'} value={done ? '00:00' : timeText(rest)} dim={paused} />
      </>
    );
  },
};
