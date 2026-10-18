import { ALARM_MS } from '../lib/chime';
import { formatClock } from '../lib/duration';
import Icon from '../components/Icons';
import { t } from '../i18n';
import { ISLAND } from './colors';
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

const TIMER_ACCENT = ISLAND.orange;
export const pausedText = (accent: string) => `color-mix(in srgb, ${accent} 70%, ${ISLAND.bg})`;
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

/**
 * A stopwatch whose face is the progress ring; paused, the hand turns into pause bars. Drawn here
 * rather than in Icons.tsx because the ring is a live gauge (dash offset, per-job colour).
 */
export function TimerGlyph({ fraction, paused, accent = TIMER_ACCENT }: { fraction: number; paused: boolean; accent?: string }) {
  const color = paused ? ISLAND.focus : accent;
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <line x1="10" y1="2.5" x2="14" y2="2.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <line x1="12" y1="2.5" x2="12" y2="4.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <circle className="timer-glyph__track" cx="12" cy="13.5" r="8" strokeWidth="2" />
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
      <rect className="timer-glyph__bar" x="9.6" y="10.6" width="1.7" height="5.8" rx="0.6" opacity={paused ? 1 : 0} />
      <rect className="timer-glyph__bar" x="12.7" y="10.6" width="1.7" height="5.8" rx="0.6" opacity={paused ? 1 : 0} />
    </svg>
  );
}

/** "05:00", "14:52", "1:02:03" */
export const timeText = (ms: number) => {
  const clock = formatClock(ms);
  return clock.length === 4 ? `0${clock}` : clock;
};

export const timerJob: JobKind<TimerState> = {
  id: 'timer',
  view(s, now) {
    const rest = left(s, now);
    const paused = s.pausedLeft !== null;
    const name = s.label ? t('timer.named', { label: s.label }) : t('timer.default');
    // Done: it opens and rings until dismissed (only its own buttons), or ALARM_MS after the end.
    if (!paused && rest <= 0) {
      return {
        glyph: <TimerGlyph fraction={0} paused={false} />,
        text: t('timer.done'),
        textColor: TIMER_ACCENT,
        color: TIMER_ACCENT,
        label: t('timer.doneLabel', { name }),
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
      label: t(paused ? 'timer.pausedLeftLabel' : 'timer.leftLabel', { name, clock: formatClock(rest) }),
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
            <IslandButton label={t('timer.restart')} primary onClick={() => job.update({ ...s, endsAt: Date.now() + s.duration })}>
              <Icon name="play" size={22} solid />
            </IslandButton>
          ) : paused ? (
            <IslandButton
              label={t('timer.resume')}
              primary
              onClick={() => job.update({ ...s, endsAt: Date.now() + (s.pausedLeft ?? 0), pausedLeft: null })}
            >
              <Icon name="play" size={22} solid />
            </IslandButton>
          ) : (
            <IslandButton label={t('timer.pause')} primary onClick={() => job.update({ ...s, pausedLeft: left(s, Date.now()) })}>
              <Icon name="pause" size={22} solid />
            </IslandButton>
          )}
          <IslandButton label={done ? t('island.dismiss') : t('timer.stop')} onClick={job.end}>
            <Icon name="x" size={22} />
          </IslandButton>
        </IslandButtons>
        <IslandClock heading={done ? t('timer.done') : paused ? t('timer.paused') : s.label || t('timer.default')} value={done ? '00:00' : timeText(rest)} dim={paused} />
      </>
    );
  },
};
