/**
 * Lengths of time for timers: `25`, `25 min`, `1h30`, `1 h 30 min`, `90s`,
 * `25:00`, `1:30:00` (English and German units). A bare number is minutes.
 * Deadlines are dates and go through dateParse.ts instead.
 */

import { getLang, locale } from '../i18n';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const MAX_DURATION = 24 * HOUR;

const secondsWord = () => (getLang() === 'de' ? 'sek' : 'sec');

/** Unit words a duration can use (German seconds are `sek`), in the order completions offer them. */
export const durationUnits = (): { word: string; ms: number }[] => [
  { word: 'min', ms: MINUTE },
  { word: 'h', ms: HOUR },
  { word: secondsWord(), ms: SECOND },
];

function unitMs(word: string): number | null {
  if (/^(?:h|hrs?|hours?|std|stunden?)$/.test(word)) return HOUR;
  if (/^(?:m|mins?|minutes?|minuten?)$/.test(word)) return MINUTE;
  if (/^(?:s|secs?|seconds?|sek|sekunden?)$/.test(word)) return SECOND;
  return null;
}

const number = (s: string) => Number(s.replace(',', '.'));

/** Milliseconds (whole seconds, 1 s to 24 h), or null if `text` is no duration. */
export function parseDurationMs(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/^(?:for|in)\s+/, '');
  let ms: number | null = null;
  const clock = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/.exec(t);
  if (clock) {
    const [a, b, c] = clock.slice(1).map((s) => (s === undefined ? undefined : Number(s)));
    ms = c === undefined ? a! * MINUTE + b! * SECOND : a! * HOUR + b! * MINUTE + c * SECOND;
  } else if (/^\d+(?:[.,]\d+)?$/.test(t)) {
    ms = number(t) * MINUTE;
  } else {
    // "1 h 30 min", "1h30", "2m 10s": number + unit pairs, a trailing bare number takes the next smaller unit.
    const re = /(\d+(?:[.,]\d+)?)\s*([a-zäöü]*)\s*/y;
    let total = 0;
    let last = Infinity;
    for (let m = re.exec(t); m; m = re.exec(t)) {
      const unit = m[2] ? unitMs(m[2]) : last === HOUR ? MINUTE : last === MINUTE ? SECOND : null;
      if (unit === null || unit >= last) return null;
      total += number(m[1]) * unit;
      last = unit;
      if (re.lastIndex === t.length) {
        ms = total;
        break;
      }
    }
  }
  if (ms === null) return null;
  ms = Math.round(ms / SECOND) * SECOND;
  return ms >= SECOND && ms <= MAX_DURATION ? ms : null;
}

/** "25 min", "1 h 30 min", "45 sec" ("45 sek" in German) — what parseDurationMs reads back. */
export function formatDuration(ms: number): string {
  const s = Math.round(ms / SECOND);
  const parts = [
    [Math.floor(s / 3600), 'h'],
    [Math.floor((s % 3600) / 60), 'min'],
    [s % 60, secondsWord()],
  ] as const;
  return parts
    .filter(([n]) => n > 0)
    .map(([n, unit]) => `${n} ${unit}`)
    .join(' ') || `0 ${secondsWord()}`;
}

/** "24:59", "1:02:03": a countdown display, rounded up to whole seconds. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / SECOND));
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** "14:25" */
export const clockTime = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
