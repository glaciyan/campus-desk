import { useEffect, useMemo, useRef, useState } from 'react';
import { MENSAS, type DietKey, type MensaDay, type MensaDish, type MensaMenu } from '../../shared/mensa';
import { locale, t, type MessageKey } from '../i18n';
import { ISLAND, notify } from '../jobs';
import { cx } from '../lib/cx';
import { DAY_MS } from '../lib/dates';
import { berlinToday, setMensaChoice, useMensa, useMensaChoice } from '../lib/mensa';
import { MEAT, matchesDiet } from '../search/mensaQuery';
import { DIET_EMOJI, DIET_LABELS } from './DietIcon';
import CoursePill from './CoursePill';
import Dot from './Dot';
import IconButton from './IconButton';
import Select from './Select';

// The Mensa page as a menu board: one day read like a printed menu
// (dish … price), with every day of the feed in a rail beside it.

// Dates are plain yyyy-mm-dd strings in Europe/Berlin; calendar math runs in UTC.
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`).getTime();
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function mondayOf(date: string): string {
  const ms = toUtc(date);
  return fromUtc(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY_MS);
}

function isoWeek(date: string): number {
  const thursday = toUtc(mondayOf(date)) + 3 * DAY_MS;
  const yearStart = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return Math.floor((thursday - yearStart) / (7 * DAY_MS)) + 1;
}

const utcFormat = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(toUtc(date)).toLocaleDateString(locale(), { timeZone: 'UTC', ...options });

const longDate = (date: string) => utcFormat(date, { weekday: 'long', day: 'numeric', month: 'long' });

/** "19–23 Oct", or "29 Sep – 2 Oct" across a month change. */
function weekRange(monday: string): string {
  const friday = fromUtc(toUtc(monday) + 4 * DAY_MS);
  return new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', day: 'numeric', month: 'short' }).formatRange(new Date(toUtc(monday)), new Date(toUtc(friday)));
}

/** "today", "tomorrow", "in 3 days", "2 days ago" in the UI language. */
function relativeDay(date: string, today: string): string {
  const diff = Math.round((toUtc(date) - toUtc(today)) / DAY_MS);
  return new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(diff, 'day');
}

/** "today 08:14" for a fetch from today (Berlin), else the date. */
function updatedLabel(fetchedAt: number): string {
  const at = new Date(fetchedAt);
  const berlin = { timeZone: 'Europe/Berlin' };
  if (at.toLocaleDateString('en-CA', berlin) === berlinToday()) {
    return t('mensa.updatedToday', { time: at.toLocaleTimeString(locale(), { ...berlin, hour: '2-digit', minute: '2-digit' }) });
  }
  return at.toLocaleDateString(locale(), { ...berlin, day: 'numeric', month: 'short' });
}

/** How long the "feed unreachable" notice stays in the island. */
const STALE_NOTICE_MS = 6000;

const euro = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/** Vegan counts as vegetarian (see `matchesDiet`); an empty list matches every dish. */
const FILTERS: { id: string; label: MessageKey; diets: DietKey[] }[] = [
  { id: 'all', label: 'mensa.filterAll', diets: [] },
  { id: 'vegetarian', label: 'mensa.filterVegetarian', diets: ['vegetarian'] },
  { id: 'vegan', label: 'mensa.filterVegan', diets: ['vegan'] },
  { id: 'meat', label: 'mensa.filterMeat', diets: MEAT },
  { id: 'fish', label: 'mensa.filterFish', diets: ['fish'] },
];

type Filter = (typeof FILTERS)[number];

const passes = (dish: MensaDish, filter: Filter) => filter.diets.length === 0 || matchesDiet(dish, filter.diets);

const hasKoeriwerk = (dishes: MensaDay['dishes']) =>
  dishes.some((d) => /\[koeri\]\s*werk/i.test(d.title));

/** "Sättigung II" -> "Sättigung": numbered lines of one kind share a group. */
const sideGroup = (category: string) => category.replace(/\s+[IVX]+$/, '') || t('mensa.sideOther');

const dietColor = (diet: DietKey) => `var(--diet-${diet})`;

const mainsOf = (day: MensaDay | undefined) => day?.dishes.filter((d) => !d.side) ?? [];

/** "Gulasch | Knödel | Salat" -> the dish and what comes with it. */
function splitTitle(dish: MensaDish) {
  const [title, ...rest] = dish.title.split(/\s*\|\s*/);
  return { title, rest: rest.join(' · ') };
}

function initialDate(days: MensaDay[]): string {
  const today = berlinToday();
  return days.find((d) => d.date >= today)?.date ?? days[days.length - 1]?.date ?? today;
}

interface Props {
  /** Selected day (yyyy-mm-dd); null selects today or the next day with a menu. */
  selected: string | null;
  onSelect: (date: string) => void;
}

export default function MensaView({ selected, onSelect }: Props) {
  const { result, refresh } = useMensa();
  if (result.state === 'idle' || result.state === 'loading') return <MensaSkeleton />;
  if (result.state === 'error') {
    return (
      <div className="mensa">
        <MensaSwitch />
        <div className="mensa__note">
          <p>{t('mensa.loadError')}</p>
          <button type="button" className="btn btn--small" onClick={refresh}>
            {t('mensa.retry')}
          </button>
        </div>
      </div>
    );
  }
  return <MensaBoard menu={result.menu} selected={selected} onSelect={onSelect} />;
}

/** Picks the canteen; the whole app follows it (page, sidebar menu, search). */
function MensaSwitch() {
  const mensa = useMensaChoice();
  return (
    <div className="mensa__seg" role="group" aria-label={t('mensa.canteen')}>
      {MENSAS.map((m) => (
        <button
          type="button"
          key={m.id}
          className={cx('mensa__seg-btn', m.id === mensa && 'mensa__seg-btn--on')}
          aria-pressed={m.id === mensa}
          onClick={() => setMensaChoice(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

/** The final layout in gray, so nothing jumps when the menu arrives. */
function MensaSkeleton() {
  return (
    <div className="mensa" role="status" aria-label={t('mensa.loading')}>
      <div className="mensa__main">
        <div className="mensa__top">
          <MensaSwitch />
        </div>
        <div className="mensa__skeleton mensa__skeleton--head" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mensa__skeleton mensa__skeleton--row" />
        ))}
      </div>
      <div className="mensa__rail">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="mensa__skeleton mensa__skeleton--day" />
        ))}
      </div>
    </div>
  );
}

function MensaBoard({ menu, selected, onSelect }: { menu: MensaMenu; selected: string | null; onSelect: (date: string) => void }) {
  const [filterId, setFilterId] = useState('all');
  const filter = FILTERS.find((f) => f.id === filterId) ?? FILTERS[0];

  const byDate = useMemo(() => new Map(menu.days.map((d) => [d.date, d])), [menu]);
  const date = selected ?? initialDate(menu.days);
  const today = berlinToday();
  const day = byDate.get(date);
  // The selected day may have no menu (a date from the search bar): step from it by date.
  const prev = menu.days.filter((d) => d.date < date).at(-1);
  const next = menu.days.find((d) => d.date > date);

  useEffect(() => {
    if (!menu.stale) return;
    const saved = new Date(menu.fetchedAt).toLocaleDateString(locale(true), { day: 'numeric', month: 'short' });
    notify({ heading: t('mensa.staleHeading'), message: t('mensa.staleNote', { date: saved }), icon: 'alert', short: t('mensa.staleShort'), color: ISLAND.amber, ms: STALE_NOTICE_MS });
  }, [menu.stale, menu.fetchedAt]);

  const mains = mainsOf(day);
  const shown = mains.filter((d) => passes(d, filter));
  const sides = day?.dishes.filter((d) => d.side) ?? [];
  const sideGroups = new Map<string, MensaDish[]>();
  for (const dish of sides) {
    const key = sideGroup(dish.category);
    sideGroups.set(key, [...(sideGroups.get(key) ?? []), dish]);
  }
  const sidePrices = new Set(sides.map((d) => d.prices[0]));
  const sidePrice = sidePrices.size === 1 ? [...sidePrices][0] : null;

  return (
    <div className="mensa">
      <div className="mensa__main">
        <div className="mensa__top">
          <div>
            <MensaSwitch />
            <p className="mensa__sub">{t('mensa.updated', { updated: updatedLabel(menu.fetchedAt) })}</p>
          </div>
          <div className="mensa__filter">
            <Select
              compact
              value={filter.id}
              options={FILTERS.map((f) => ({ value: f.id, label: t(f.label) }))}
              onChange={setFilterId}
              trigger={{ 'aria-label': t('mensa.filterBy') }}
            />
          </div>
        </div>

        <header className="mensa__day">
          <IconButton look="box" icon="chevron-left" label={t('mensa.prevDay')} disabled={!prev} onClick={() => prev && onSelect(prev.date)} />
          <div>
            <p className={cx('mensa__rel', date < today && 'mensa__rel--past')}>{relativeDay(date, today)}</p>
            <h2 className="mensa__date">{longDate(date)}</h2>
            {day && mains.length > 0 && (
              <p className="mensa__legend">
                {filter.id === 'all' ? t('mensa.mainDishes', { count: mains.length }) : t('mensa.dishesMatch', { shown: shown.length, total: mains.length })}
              </p>
            )}
          </div>
          <IconButton look="box" icon="chevron-right" label={t('mensa.nextDay')} disabled={!next} onClick={() => next && onSelect(next.date)} />
        </header>

        {!day ? (
          <div className="mensa__empty">
            <h3>{t('mensa.noMenuOn', { date: longDate(date) })}</h3>
            <p>{t('mensa.noMenuText')}</p>
            {next && (
              <button type="button" className="btn btn--primary" onClick={() => onSelect(next.date)}>
                {t('mensa.nextMenu', { day: utcFormat(next.date, { weekday: 'long', day: 'numeric' }) })}
              </button>
            )}
          </div>
        ) : mains.length === 0 ? (
          <p className="mensa__note">{t('mensa.noMains')}</p>
        ) : shown.length === 0 ? (
          <p className="mensa__empty mensa__empty--small">{t('mensa.noFilterDish', { filter: t(filter.label).toLowerCase() })}</p>
        ) : (
          <ol className="mensa__list">
            {shown.map((dish, i) => (
              <DishRow key={`${date}-${dish.category}-${i}`} dish={dish} />
            ))}
          </ol>
        )}

        {sideGroups.size > 0 && (
          <section className="mensa__sides" aria-label={t('mensa.sides')}>
            <h3 className="mensa__label">
              {t('mensa.sides')}
              {sidePrice !== null && <span className="mensa__side-price">{t('mensa.sidePrice', { price: euro(sidePrice) })}</span>}
            </h3>
            {[...sideGroups].map(([name, items]) => (
              <p key={name} className="mensa__side-row">
                <b>{name}</b>
                {items.map((dish, i) => (
                  <span key={i} className="mensa__side" title={dish.codes.length > 0 ? t('mensa.sideCodes', { codes: dish.codes.join(', ') }) : undefined}>
                    {dish.title}
                  </span>
                ))}
              </p>
            ))}
          </section>
        )}

        {day && <p className="mensa__disclaimer">{t('mensa.disclaimer')}</p>}
      </div>

      <DayRail menu={menu} date={date} today={today} filter={filter} onSelect={onSelect} />
    </div>
  );
}

/** Every day of the feed, grouped by week: the first dish that passes the filter and a dot per dish. */
function DayRail({ menu, date, today, filter, onSelect }: { menu: MensaMenu; date: string; today: string; filter: Filter; onSelect: (date: string) => void }) {
  const weeks = new Map<string, MensaDay[]>();
  for (const day of menu.days) {
    const monday = mondayOf(day.date);
    weeks.set(monday, [...(weeks.get(monday) ?? []), day]);
  }

  // Keeps the selected day in view where the rail is a scrolling strip (narrow screens).
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    rail.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [date]);

  return (
    <nav ref={rail} className="mensa__rail" aria-label={t('mensa.days')}>
      {[...weeks].map(([monday, days]) => (
        <div key={monday} className="mensa__week">
          <h4 className="mensa__label">{t('mensa.week', { week: isoWeek(monday), range: weekRange(monday) })}</h4>
          {days.map((d) => {
            const matching = mainsOf(d).filter((x) => passes(x, filter));
            return (
              <button
                type="button"
                key={d.date}
                className={cx('mensa__railday', d.date === date && 'mensa__railday--on', (d.date < today || matching.length === 0) && 'mensa__railday--dim')}
                aria-current={d.date === date ? 'date' : undefined}
                onClick={() => onSelect(d.date)}
              >
                <span className="mensa__railhead">
                  <b>{utcFormat(d.date, { weekday: 'short' })}</b>
                  {utcFormat(d.date, { day: 'numeric', month: 'short' })}
                  {d.date === today && <em className="mensa__railtoday">{t('common.today')}</em>}
                  {hasKoeriwerk(d.dishes) && (
                    <CoursePill color="var(--orange)" className="mensa__koeri" title={t('mensa.koeriTitle')}>
                      [koeri]
                    </CoursePill>
                  )}
                </span>
                <span className="mensa__railpeek">{matching[0] ? splitTitle(matching[0]).title : t('mensa.noMatchTab')}</span>
                {matching.length > 0 && (
                  <span className="mensa__raildots">
                    {matching.map((x, i) => (
                      <Dot key={i} color={x.diet[0] ? dietColor(x.diet[0]) : undefined} size="sm" />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** A menu line: diet, serving line, dish … student price (the first of students, staff, guests). */
function DishRow({ dish }: { dish: MensaDish }) {
  const [open, setOpen] = useState(false);
  const { title, rest } = splitTitle(dish);
  const price = dish.prices[0];
  const diets = dish.diet.map((k) => DIET_LABELS[k]).join(', ');

  return (
    <li className="mensa__dish">
      <span className="mensa__emoji" role={diets ? 'img' : undefined} aria-label={diets || undefined} title={diets || undefined}>
        {dish.diet.map((k) => DIET_EMOJI[k]).join('')}
      </span>
      <div className="mensa__dish-body">
        <span className="mensa__cat">{dish.category}</span>
        <div className="mensa__dish-line">
          <h3 className="mensa__dish-title">{title}</h3>
          <span className="mensa__leader" aria-hidden />
          <span className="mensa__price">{price === null ? '–' : euro(price)}</span>
        </div>
        {rest && <p className="mensa__dish-with">{rest}</p>}
        {dish.codes.length > 0 && (
          <button type="button" className="mensa__allergens" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t('mensa.additives', { codes: dish.codes.join(', ') }) : t('mensa.allergensCount', { count: dish.codes.length })}
          </button>
        )}
      </div>
    </li>
  );
}
