import Icon from '../../components/Icons';
import { inDays, parseDateText, toLocalISO } from '../../lib/dateParse';
import type { SearchContext, SearchSource } from '../types';

/**
 * Date quick answers, shown as a gray chip after the text:
 *
 *     days until 24 dec      -> 74 days
 *     days since 2026-01-01  -> 282 days ago
 *     in 3 weeks             -> Sat 31 Oct
 *     friday + 2 weeks       -> Fri 30 Oct
 */

const DAY_MS = 86_400_000;
const UNIT_DAYS: Record<string, number> = { d: 1, day: 1, days: 1, w: 7, week: 7, weeks: 7, month: 30, months: 30 };

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const daysFromToday = (iso: string) =>
  Math.round((new Date(`${iso}T00:00:00`).getTime() - startOfToday().getTime()) / DAY_MS);

const label = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

function plural(n: number, unit: string) {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** A parsed date plus whole days into the future (negative: past), or null. */
function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
}

export function dateAnswer(query: string): string | null {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return null;

  const until = /^(?:how many )?days? (until|till|to|since|from) (.+)$|^(until|till|since) (.+)$/.exec(q);
  if (until) {
    const word = until[1] ?? until[3];
    const iso = parseDateText(until[2] ?? until[4]);
    if (!iso) return null;
    const diff = daysFromToday(iso);
    if (word === 'since' || word === 'from') {
      if (diff > 0) return null;
      return diff === 0 ? 'today' : `${plural(-diff, 'day')} ago`;
    }
    if (diff < 0) return `${plural(-diff, 'day')} ago`;
    return diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : plural(diff, 'day');
  }

  const inN = /^in (\d+) ?(day|days|week|weeks|month|months)$/.exec(q);
  if (inN) return label(addDays(inDays(0), Number(inN[1]) * UNIT_DAYS[inN[2]]));

  const shifted = /^(.+?) ?([+-]) ?(\d+) ?(d|days?|w|weeks?|months?)$/.exec(q);
  if (shifted) {
    const base = parseDateText(shifted[1]);
    if (!base) return null;
    const days = Number(shifted[3]) * UNIT_DAYS[shifted[4]] * (shifted[2] === '-' ? -1 : 1);
    return label(addDays(base, days));
  }
  return null;
}

export const dateMathSource: SearchSource = {
  id: 'date-math',
  chip: 'copy',
  title: () => 'Date',
  answer: (ctx) => dateAnswer(ctx.query),
  search(ctx: SearchContext) {
    const answer = dateAnswer(ctx.query);
    if (answer === null) return [];
    return [
      {
        key: 'result',
        score: 1,
        icon: <Icon name="calendar" size={15} />,
        title: answer,
        preview: (
          <span className="finder__result">
            <span className="card__course finder__editor-chip finder__chip--gray">{answer}</span>
            <span className="finder__sub">{ctx.query.trim()} · Enter copies the result</span>
          </span>
        ),
        onSelect: () => {
          void navigator.clipboard?.writeText(answer).catch(() => {});
        },
      },
    ];
  },
};
