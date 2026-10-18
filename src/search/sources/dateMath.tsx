import { t } from '../../i18n';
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
 *
 * German works the same (`tage bis 24.12.`, `in 3 wochen`, `freitag + 2 wochen`),
 * whatever the UI language.
 */

const UNIT = String.raw`(?:d|days?|tage?n?|w|weeks?|wochen?|months?|monate?n?)`;

/** Length in days of a unit word (a month is 30). */
const unitDays = (word: string) => (/^(?:d|days?|tage?n?)$/.test(word) ? 1 : /^(?:w|weeks?|wochen?)$/.test(word) ? 7 : 30);

function dateAnswer(query: string): string | null {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return null;

  const until = /^(?:(?:how many|wie viele) )?(?:days?|tage?) (until|till|to|since|from|bis|seit) (.+)$|^(until|till|since|bis|seit) (.+)$/.exec(q);
  if (until) {
    const word = until[1] ?? until[3];
    const iso = parseDateText(until[2] ?? until[4]);
    if (!iso) return null;
    const diff = daysUntil(iso);
    if (word === 'since' || word === 'from' || word === 'seit') {
      if (diff > 0) return null;
      return diff === 0 ? t('deadline.short.today') : t('count.daysAgo', { count: -diff });
    }
    if (diff < 0) return t('count.daysAgo', { count: -diff });
    return diff === 0 ? t('deadline.short.today') : diff === 1 ? t('deadline.short.tomorrow') : t('count.days', { count: diff });
  }

  const inN = new RegExp(`^in (\\d+) ?(${UNIT})$`).exec(q);
  if (inN && inN[2] !== 'd' && inN[2] !== 'w') return dateLabel(inDays(Number(inN[1]) * unitDays(inN[2])));

  const shifted = new RegExp(`^(.+?) ?([+-]) ?(\\d+) ?(${UNIT})$`).exec(q);
  if (shifted) {
    const base = parseDateText(shifted[1]);
    if (!base) return null;
    const days = Number(shifted[3]) * unitDays(shifted[4]) * (shifted[2] === '-' ? -1 : 1);
    return dateLabel(shiftISO(base, days));
  }
  return null;
}

export const dateMathSource = answerSource('date-math', () => t('src.date'), 'calendar', (ctx) => dateAnswer(ctx.query));
