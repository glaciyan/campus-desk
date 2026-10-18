/**
 * Natural-language dates shared by task import (`due: 16 oct`) and the search
 * bar's quick-add. English and German whatever the UI language; always local
 * time, `yyyy-mm-dd` out.
 *
 * Accepted: today/tomorrow, weekday names (next occurrence, never today),
 * `next friday`, `next week`, `in 3 days`/`in 2 weeks`/`in a month` (a month is 30 days), `2026-10-20`, `24.10.`, `16 oct`, `16th oct`, `oct 16`; with `bareDay` also a lone
 * day number (`16`, `16th`).
 */

import { getLang } from '../i18n';

const WEEKDAYS = [
  ['sun', 'sunday', 'sonntag', 'so'],
  ['mon', 'monday', 'montag', 'mo'],
  ['tue', 'tuesday', 'dienstag', 'di'],
  ['wed', 'wednesday', 'mittwoch', 'mi'],
  ['thu', 'thursday', 'donnerstag', 'do'],
  ['fri', 'friday', 'freitag', 'fr'],
  ['sat', 'saturday', 'samstag', 'sa'],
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

const NEXT_WORDS = ['next', 'nächsten', 'nächste', 'nächster'];
const THIS_WORDS = ['this', 'coming', 'diesen', 'kommenden'];

/** Units of `in N <unit>`: English and German, singular and plural, in days. */
const UNIT_DAYS: [RegExp, number, string][] = [
  [/^(?:days?|tage?n?)$/i, 1, 'day'],
  [/^(?:weeks?|wochen?)$/i, 7, 'week'],
  [/^(?:months?|monate?n?)$/i, 30, 'month'],
];
const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, ein: 1, eine: 1, einen: 1, einem: 1, two: 2, zwei: 2, three: 3, drei: 3, four: 4, vier: 4,
  five: 5, fünf: 5, six: 6, sechs: 6, seven: 7, sieben: 7, eight: 8, acht: 8, nine: 9, neun: 9, ten: 10, zehn: 10,
};
/** The count in `in <count> <unit>`: digits or a small number word; null otherwise. */
const countWord = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUMBER_WORDS[w.toLowerCase()] ?? null);

/** Unit names (in the UI language) a partial `in N <frag>` can still become, singular for 1. */
export function relativeUnits(count: number): string[] {
  if (getLang() === 'de') return count === 1 ? ['tag', 'woche', 'monat'] : ['tage', 'wochen', 'monate'];
  return UNIT_DAYS.map(([, , name]) => (count === 1 ? name : `${name}s`));
}

export function toLocalISO(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A `yyyy-mm-dd` string as a Date at local midnight. */
export const fromISO = (iso: string) => new Date(`${iso}T00:00:00`);

/** `iso` moved by whole days; today when empty. */
export function shiftISO(iso: string, days: number): string {
  const d = iso ? fromISO(iso) : new Date();
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
}

export const inDays = (n: number) => shiftISO('', n);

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

/** A month name or abbreviation, with or without the dot German abbreviations carry (`okt.`). */
const monthIndex = (w: string) => MONTHS.findIndex((names) => names.includes(w.replace(/\.$/, '')));
const dayNumber = (w: string) => {
  const m = /^(\d{1,2})(?:st|nd|rd|th|\.)?$/.exec(w);
  return m ? Number(m[1]) : 0;
};

/** Parses a date starting at `words[i]`; returns it and how many words it used. */
export function parseDateAt(words: string[], i: number, bareDay = false): { date: string; used: number } | null {
  const w = words[i].toLowerCase().replace(/,$/, '');
  if (w === 'today' || w === 'heute') return { date: inDays(0), used: 1 };
  if (w === 'tomorrow' || w === 'morgen') return { date: inDays(1), used: 1 };
  if (w === 'in') {
    const count = countWord(words[i + 1] ?? '');
    const unit = UNIT_DAYS.find(([re]) => re.test((words[i + 2] ?? '').replace(/,$/, '')));
    if (count !== null && unit) return { date: inDays(count * unit[1]), used: 3 };
  }
  // "next wednesday" is the one in next week; "this friday" the coming one; "next week" is next Monday.
  if (NEXT_WORDS.includes(w) || THIS_WORDS.includes(w)) {
    const target = (words[i + 1] ?? '').toLowerCase().replace(/,$/, '');
    const wd = WEEKDAYS.findIndex((names) => names.includes(target));
    if (wd >= 0) {
      const ahead = ((wd - new Date().getDay() + 6) % 7) + 1;
      const sameWeek = new Date().getDay() !== 0 && new Date().getDay() + ahead <= 7;
      return { date: inDays(NEXT_WORDS.includes(w) && sameWeek ? ahead + 7 : ahead), used: 2 };
    }
    if (NEXT_WORDS.includes(w) && /^(?:week|woche)$/.test(target)) {
      return { date: inDays(((8 - new Date().getDay()) % 7) || 7), used: 2 };
    }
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
