import type { DietKey, MensaDay, MensaDish } from '../../shared/mensa';
import { DIET_LABELS } from '../components/DietIcon';
import { berlinToday } from '../lib/mensa';
import { DAY_MS } from '../lib/dates';

/**
 * Mensa part of the search bar. A query that contains "mensa" (or "canteen")
 * is read as a small command language: every other word is first offered to
 * the RULES below, and whatever no rule claims stays free text.
 *
 *   mensa                  -> the next day's main dishes (today if available)
 *   mensa today / tomorrow / fri / 13   -> that day's main dishes
 *   mensa veg / vegan / fish / fleisch  -> only those dishes
 *   mensa fri vegan curry              -> rules and free text combine
 *
 * Without "mensa" the words are plain text, matched closely (no loose
 * abbreviations) against upcoming dishes: an ordinary search rarely finds food.
 * To add a new keyword, add a rule; nothing else needs to change.
 */

interface MensaHit {
  dish: MensaDish;
  date: string;
  key: string;
  score: number;
}

interface MensaSearchResult {
  hits: MensaHit[];
  /** True when the query picked a single day to list (more rows are shown). */
  listing: boolean;
}

type Constraint = { kind: 'day'; day: MensaDay } | { kind: 'diet'; diets: DietKey[] };

interface RuleContext {
  today: string;
  /** Every day the feed contains, past ones included. */
  days: MensaDay[];
}

/** Claims a word by returning a constraint; null leaves it to the next rule. */
type Rule = (word: string, ctx: RuleContext) => Constraint | null;

const MENSA_WORDS = new Set(['mensa', 'canteen']);

// ---------- day rules ----------

const WEEKDAYS: Record<string, number> = {
  mon: 1, monday: 1, mo: 1, montag: 1,
  tue: 2, tues: 2, tuesday: 2, di: 2, dienstag: 2,
  wed: 3, wednesday: 3, mi: 3, mittwoch: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, do: 4, donnerstag: 4,
  fri: 5, friday: 5, fr: 5, freitag: 5,
};

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

const dayRule: Rule = (word, { today, days }) => {
  const find = (match: (d: MensaDay) => boolean): Constraint | null => {
    const day = days.find(match);
    return day ? { kind: 'day', day } : null;
  };
  // A bare number is a day of the current month, past days included.
  if (/^\d{1,2}$/.test(word)) {
    return find((d) => d.date.startsWith(today.slice(0, 7)) && Number(d.date.slice(8)) === Number(word));
  }
  if (word === 'today' || word === 'heute') return find((d) => d.date === today);
  if (word === 'tomorrow' || word === 'morgen') return find((d) => d.date === addDays(today, 1));
  const weekday = WEEKDAYS[word];
  if (weekday === undefined) return null;
  // The next such weekday, today included.
  return find((d) => d.date >= today && new Date(`${d.date}T00:00:00Z`).getUTCDay() === weekday);
};

// ---------- diet rules ----------

export const MEAT: DietKey[] = ['pork', 'beef', 'veal', 'game', 'poultry'];

/** Ordered: a typed prefix ("veg") resolves to the first alias it starts. */
const DIET_ALIASES: [string, DietKey[]][] = [
  ['vegetarian', ['vegetarian']],
  ['vegetarisch', ['vegetarian']],
  ['veggie', ['vegetarian']],
  ['vegan', ['vegan']],
  ['pork', ['pork']],
  ['schwein', ['pork']],
  ['beef', ['beef']],
  ['rind', ['beef']],
  ['veal', ['veal']],
  ['kalb', ['veal']],
  ['game', ['game']],
  ['wild', ['game']],
  ['poultry', ['poultry']],
  ['chicken', ['poultry']],
  ['geflügel', ['poultry']],
  ['fish', ['fish']],
  ['fisch', ['fish']],
  ['meat', MEAT],
  ['fleisch', MEAT],
];

const dietRule: Rule = (word) => {
  if (word.length < 3) return null;
  const hit =
    DIET_ALIASES.find(([alias]) => alias === word) ?? DIET_ALIASES.find(([alias]) => alias.startsWith(word));
  return hit ? { kind: 'diet', diets: hit[1] } : null;
};

const RULES: Rule[] = [dayRule, dietRule];

// ---------- matching ----------

/** Vegan dishes count as vegetarian; every other diet matches only itself. */
export function matchesDiet(dish: MensaDish, wanted: DietKey[]): boolean {
  return wanted.some((d) => dish.diet.includes(d) || (d === 'vegetarian' && dish.diet.includes('vegan')));
}

function dishFields(dish: MensaDish) {
  return [
    { text: dish.title, weight: 3 },
    { text: dish.category, weight: 1.5 },
    { text: dish.diet.map((d) => DIET_LABELS[d]).join(' '), weight: 1.5 },
  ];
}

/** A word counts where a menu word starts with it, or (from 4 letters) contains it: "wurst" finds "Currywurst". */
function scoreWord(text: string, word: string): number {
  const menuWords = text.toLowerCase().split(/[^\p{L}\p{N}&]+/u);
  if (menuWords.includes(word)) return 100;
  if (word.length >= 3 && menuWords.some((w) => w.startsWith(word))) return 60;
  return word.length >= 4 && menuWords.some((w) => w.includes(word)) ? 40 : 0;
}

/** Every word must match the dish; null when one doesn't. */
function scoreDish(words: string[], dish: MensaDish): number | null {
  const fields = dishFields(dish);
  let total = 0;
  for (const word of words) {
    const best = Math.max(...fields.map((f) => scoreWord(f.text, word) * f.weight));
    if (best === 0) return null;
    total += best;
  }
  return total;
}

export function searchMensa(tokens: string[], allDays: MensaDay[]): MensaSearchResult {
  const today = berlinToday();
  const upcoming = allDays.filter((d) => d.date >= today);
  const asksMensa = tokens.some((t) => MENSA_WORDS.has(t));

  const hit = (dish: MensaDish, day: MensaDay, index: number, score: number): MensaHit => ({
    dish,
    date: day.date,
    key: `${day.date}-${index}`,
    score,
  });

  if (asksMensa) {
    const ctx: RuleContext = { today, days: allDays };
    let day: MensaDay | undefined;
    const diets: DietKey[] = [];
    const text: string[] = [];
    for (const word of tokens.filter((t) => !MENSA_WORDS.has(t))) {
      let claimed: Constraint | null = null;
      for (const rule of RULES) if ((claimed = rule(word, ctx))) break;
      if (claimed?.kind === 'day') day = claimed.day;
      else if (claimed?.kind === 'diet') diets.push(...claimed.diets);
      else text.push(word);
    }

    // Free text alone searches all upcoming days; anything else lists one day.
    const listing = day !== undefined || diets.length > 0 || text.length === 0;
    if (listing) {
      const target = day ?? upcoming[0];
      const hits: MensaHit[] = [];
      target?.dishes.forEach((dish, i) => {
        if (dish.side) return;
        if (diets.length > 0 && !matchesDiet(dish, diets)) return;
        if (text.length > 0 && scoreDish(text, dish) === null) return;
        hits.push(hit(dish, target, i, 1000 - i)); // keep feed order
      });
      return { hits, listing: true };
    }
  }

  const words = tokens.filter((t) => !MENSA_WORDS.has(t));
  const hits: MensaHit[] = [];
  for (const day of upcoming) {
    day.dishes.forEach((dish, i) => {
      const score = scoreDish(words, dish);
      if (score !== null) hits.push(hit(dish, day, i, score));
    });
  }
  return { hits: hits.sort((a, b) => b.score - a.score), listing: false };
}
