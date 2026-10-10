/**
 * Natural-language dates shared by task import (`due: 16 oct`) and the search
 * bar's quick-add. English and German; always local time, `yyyy-mm-dd` out.
 *
 * Accepted: today/tomorrow, weekday names (next occurrence, never today),
 * `in 3 days`, `2026-10-20`, `24.10.`, `16 oct`, `16th oct`, `oct 16`; with `bareDay` also a lone
 * day number (`16`, `16th`).
 */

const WEEKDAYS = [
  ['sun', 'sunday', 'sonntag'],
  ['mon', 'monday', 'montag'],
  ['tue', 'tuesday', 'dienstag'],
  ['wed', 'wednesday', 'mittwoch'],
  ['thu', 'thursday', 'donnerstag'],
  ['fri', 'friday', 'freitag'],
  ['sat', 'saturday', 'samstag'],
];

const MONTHS = [
  ['jan', 'january', 'januar'],
  ['feb', 'february', 'februar'],
  ['mar', 'march', 'mär', 'märz', 'maerz'],
  ['apr', 'april'],
  ['may', 'mai'],
  ['jun', 'june', 'juni'],
  ['jul', 'july', 'juli'],
  ['aug', 'august'],
  ['sep', 'sept', 'september'],
  ['oct', 'october', 'okt', 'oktober'],
  ['nov', 'november'],
  ['dec', 'december', 'dez', 'dezember'],
];

export function toLocalISO(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toLocalISO(d);
}

/** The next day/month (0-based) on or after today; null if it doesn't exist. */
function nextOccurrence(day: number, month: number): string | null {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d = new Date(today.getFullYear(), month, day);
  if (d.getMonth() !== month) return null;
  if (d < today) d.setFullYear(d.getFullYear() + 1);
  return d.getMonth() === month ? toLocalISO(d) : null;
}

/** The next date on or after today with this day of the month (this month if it has not passed, else the next that has it). */
function nextDayOfMonth(day: number): string | null {
  const now = new Date();
  for (let k = 0; k < 14; k++) {
    const d = new Date(now.getFullYear(), now.getMonth() + k, day);
    if (d.getDate() === day && d >= new Date(now.getFullYear(), now.getMonth(), now.getDate())) return toLocalISO(d);
  }
  return null;
}

const monthIndex = (w: string) => MONTHS.findIndex((names) => names.includes(w));
const dayNumber = (w: string) => {
  const m = /^(\d{1,2})(?:st|nd|rd|th|\.)?$/.exec(w);
  return m ? Number(m[1]) : 0;
};

/** Parses a date starting at `words[i]`; returns it and how many words it used. */
export function parseDateAt(words: string[], i: number, bareDay = false): { date: string; used: number } | null {
  const w = words[i].toLowerCase().replace(/,$/, '');
  if (w === 'today' || w === 'heute') return { date: inDays(0), used: 1 };
  if (w === 'tomorrow' || w === 'morgen') return { date: inDays(1), used: 1 };
  if (w === 'in' && /^\d+$/.test(words[i + 1] ?? '') && /^days?$|^tage?n?$/i.test(words[i + 2] ?? '')) {
    return { date: inDays(Number(words[i + 1])), used: 3 };
  }
  const day = WEEKDAYS.findIndex((names) => names.includes(w));
  if (day >= 0) {
    // Next occurrence, never today.
    const ahead = ((day - new Date().getDay() + 6) % 7) + 1;
    return { date: inDays(ahead), used: 1 };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(w)) {
    const d = new Date(`${w}T00:00:00`);
    if (!Number.isNaN(d.getTime()) && toLocalISO(d) === w) return { date: w, used: 1 };
  }
  const dm = /^(\d{1,2})\.(\d{1,2})\.?$/.exec(w);
  if (dm) {
    const date = nextOccurrence(Number(dm[1]), Number(dm[2]) - 1);
    if (date) return { date, used: 1 };
  }
  // "16 oct", "16th of october", "oct 16"
  const next = (words[i + 1] ?? '').toLowerCase().replace(/,$/, '');
  const dayThenMonth = dayNumber(w) > 0 && monthIndex(next) >= 0;
  const monthThenDay = monthIndex(w) >= 0 && dayNumber(next) > 0;
  if (dayThenMonth || monthThenDay) {
    const date = nextOccurrence(dayNumber(dayThenMonth ? w : next), monthIndex(dayThenMonth ? next : w));
    if (date) return { date, used: 2 };
  }
  // A lone day number ("16"): this month's 16th, or next month's once it has passed.
  if (bareDay && dayNumber(w) > 0 && dayNumber(w) <= 31) {
    const date = nextDayOfMonth(dayNumber(w));
    if (date) return { date, used: 1 };
  }
  return null;
}

/** Parses `text` as one date; null if any of it is not part of a date. */
export function parseDateText(text: string): string | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const hit = parseDateAt(words, 0);
  return hit && hit.used === words.length ? hit.date : null;
}
