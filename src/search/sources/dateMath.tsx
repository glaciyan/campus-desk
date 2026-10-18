import { inDays, parseDateText, shiftISO } from '../../lib/dateParse';
import { daysUntil } from '../../lib/dates';
import { dateLabel } from '../tokens';
import { answerSource } from './answer';

/**
 * Date quick answers, shown as a gray chip after the text:
 *
 *     days until 24 dec      -> 74 days
 *     days since 2026-01-01  -> 282 days ago
 *     in 3 weeks             -> Sat 31 Oct
 *     friday + 2 weeks       -> Fri 30 Oct
 */

const UNIT_DAYS: Record<string, number> = { d: 1, day: 1, days: 1, w: 7, week: 7, weeks: 7, month: 30, months: 30 };

function plural(n: number, unit: string) {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

function dateAnswer(query: string): string | null {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return null;

  const until = /^(?:how many )?days? (until|till|to|since|from) (.+)$|^(until|till|since) (.+)$/.exec(q);
  if (until) {
    const word = until[1] ?? until[3];
    const iso = parseDateText(until[2] ?? until[4]);
    if (!iso) return null;
    const diff = daysUntil(iso);
    if (word === 'since' || word === 'from') {
      if (diff > 0) return null;
      return diff === 0 ? 'today' : `${plural(-diff, 'day')} ago`;
    }
    if (diff < 0) return `${plural(-diff, 'day')} ago`;
    return diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : plural(diff, 'day');
  }

  const inN = /^in (\d+) ?(day|days|week|weeks|month|months)$/.exec(q);
  if (inN) return dateLabel(inDays(Number(inN[1]) * UNIT_DAYS[inN[2]]));

  const shifted = /^(.+?) ?([+-]) ?(\d+) ?(d|days?|w|weeks?|months?)$/.exec(q);
  if (shifted) {
    const base = parseDateText(shifted[1]);
    if (!base) return null;
    const days = Number(shifted[3]) * UNIT_DAYS[shifted[4]] * (shifted[2] === '-' ? -1 : 1);
    return dateLabel(shiftISO(base, days));
  }
  return null;
}

export const dateMathSource = answerSource('date-math', 'Date', 'calendar', (ctx) => dateAnswer(ctx.query));
