import { useEffect, useMemo, useState } from 'react';
import { MENSAS, type DietKey, type MensaDay, type MensaDish, type MensaMenu } from '../../shared/mensa';
import { locale, t, type MessageKey } from '../i18n';
import { ISLAND, notify } from '../jobs';
import { cx } from '../lib/cx';
import { DAY_MS } from '../lib/dates';
import { berlinToday, setMensaChoice, useMensa, useMensaChoice } from '../lib/mensa';
import { MEAT, matchesDiet } from '../search/mensaQuery';
import { DIET_LABELS, DIET_ORDER } from './DietIcon';
import CoursePill from './CoursePill';
import Dot from './Dot';
import IconButton from './IconButton';
import Icon from './Icons';
import { MensaPrototype, PrototypeSwitcher, usePrototypeVariant } from './MensaView.prototype';

// Dates are plain yyyy-mm-dd strings in Europe/Berlin; calendar math runs in UTC.
export const toUtc = (date: string) => new Date(`${date}T00:00:00Z`).getTime();
export const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function mondayOf(date: string): string {
  const ms = toUtc(date);
  return fromUtc(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY_MS);
}

export function isoWeek(date: string): number {
  const thursday = toUtc(mondayOf(date)) + 3 * DAY_MS;
  const yearStart = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return Math.floor((thursday - yearStart) / (7 * DAY_MS)) + 1;
}

export const utcFormat = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(toUtc(date)).toLocaleDateString(locale(), { timeZone: 'UTC', ...options });

export const longDate = (date: string) => utcFormat(date, { weekday: 'long', day: 'numeric', month: 'long' });

/** "19–23 Oct", or "29 Sep – 2 Oct" across a month change. */
export function weekRange(monday: string): string {
  const friday = fromUtc(toUtc(monday) + 4 * DAY_MS);
  return new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', day: 'numeric', month: 'short' }).formatRange(new Date(toUtc(monday)), new Date(toUtc(friday)));
}

/** "today 08:14" for a fetch from today (Berlin), else the date. */
export function updatedLabel(fetchedAt: number): string {
  const at = new Date(fetchedAt);
  const berlin = { timeZone: 'Europe/Berlin' };
  if (at.toLocaleDateString('en-CA', berlin) === berlinToday()) {
    return t('mensa.updatedToday', { time: at.toLocaleTimeString(locale(), { ...berlin, hour: '2-digit', minute: '2-digit' }) });
  }
  return at.toLocaleDateString(locale(), { ...berlin, day: 'numeric', month: 'short' });
}

/** How long the "feed unreachable" notice stays in the island. */
const STALE_NOTICE_MS = 6000;

export const euro = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/** Vegan counts as vegetarian (see `matchesDiet`); an empty list matches every dish. */
export const FILTERS: { id: string; label: MessageKey; diets: DietKey[] }[] = [
  { id: 'all', label: 'mensa.filterAll', diets: [] },
  { id: 'vegetarian', label: 'mensa.filterVegetarian', diets: ['vegetarian'] },
  { id: 'vegan', label: 'mensa.filterVegan', diets: ['vegan'] },
  { id: 'meat', label: 'mensa.filterMeat', diets: MEAT },
  { id: 'fish', label: 'mensa.filterFish', diets: ['fish'] },
];

export type Filter = (typeof FILTERS)[number];

export const passes = (dish: MensaDish, filter: Filter) => filter.diets.length === 0 || matchesDiet(dish, filter.diets);

export const hasKoeriwerk = (dishes: MensaDay['dishes']) =>
  dishes.some((d) => /\[koeri\]\s*werk/i.test(d.title));

function dietOf(dishes: MensaDish[]): DietKey[] {
  const present = new Set(dishes.flatMap((d) => d.diet));
  return DIET_ORDER.filter((k) => present.has(k));
}

/** "Sättigung II" -> "Sättigung": numbered lines of one kind share a group. */
export const sideGroup = (category: string) => category.replace(/\s+[IVX]+$/, '') || t('mensa.sideOther');

export const dietColor = (diet: DietKey) => `var(--diet-${diet})`;

export function initialDate(days: MensaDay[]): string {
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
  const variant = usePrototypeVariant(); // PROTOTYPE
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
  // PROTOTYPE (mensa redesigns): ?variant=B|C|D swaps the layout; A is the current page.
  return (
    <>
      {variant === 'A' ? (
        <MensaMenuView menu={result.menu} selected={selected} onSelect={onSelect} />
      ) : (
        <MensaPrototype menu={result.menu} selected={selected} onSelect={onSelect} />
      )}
      <PrototypeSwitcher />
    </>
  );
}

/** Picks the canteen; the whole app follows it (page, sidebar menu, search). */
export function MensaSwitch() {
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
      <MensaSwitch />
      <div className="mensa__days">
        {[0, 1, 2, 3, 4].map((d) => (
          <div key={d} className="mensa__tab mensa__skeleton" />
        ))}
      </div>
      <div className="mensa__cards">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mensa__dish mensa__skeleton" />
        ))}
      </div>
    </div>
  );
}

function MensaMenuView({
  menu,
  selected,
  onSelect,
}: {
  menu: MensaMenu;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const [filterId, setFilterId] = useState('all');
  const filter = FILTERS.find((f) => f.id === filterId) ?? FILTERS[0];

  const byDate = useMemo(() => new Map(menu.days.map((d) => [d.date, d])), [menu]);
  const weeks = useMemo(() => [...new Set(menu.days.map((d) => mondayOf(d.date)))].sort(), [menu]);
  const date = selected ?? initialDate(menu.days);
  const monday = mondayOf(date);
  const weekIndex = weeks.indexOf(monday);
  const today = berlinToday();
  const day = byDate.get(date);

  useEffect(() => {
    if (!menu.stale) return;
    const saved = new Date(menu.fetchedAt).toLocaleDateString(locale(true), { day: 'numeric', month: 'short' });
    notify({ heading: t('mensa.staleHeading'), message: t('mensa.staleNote', { date: saved }), icon: 'alert', short: t('mensa.staleShort'), color: ISLAND.amber, ms: STALE_NOTICE_MS });
  }, [menu.stale, menu.fetchedAt]);

  const goWeek = (target: string | undefined) => {
    if (!target) return;
    const first = menu.days.find((d) => mondayOf(d.date) === target);
    if (first) onSelect(first.date);
  };

  const mains = day?.dishes.filter((d) => !d.side) ?? [];
  const shown = mains.filter((d) => passes(d, filter));
  const sides = day?.dishes.filter((d) => d.side) ?? [];
  const sideGroups = new Map<string, MensaDish[]>();
  for (const dish of sides) {
    const key = sideGroup(dish.category);
    sideGroups.set(key, [...(sideGroups.get(key) ?? []), dish]);
  }
  const sidePrices = new Set(sides.map((d) => d.prices[0]));
  const sidePrice = sidePrices.size === 1 ? [...sidePrices][0] : null;
  const nextMenu = menu.days.find((d) => d.date > date && d.dishes.some((x) => !x.side));

  return (
    <div className="mensa">
      <div className="mensa__head">
        <div>
          <MensaSwitch />
          <p className="mensa__sub">
            {t('mensa.sub', { week: isoWeek(monday), range: weekRange(monday), updated: updatedLabel(menu.fetchedAt) })}
          </p>
        </div>
        <div className="mensa__weeknav">
          <button type="button" className="btn" onClick={() => onSelect(initialDate(menu.days))}>
            {t('common.today')}
          </button>
          <IconButton look="box" icon="chevron-left" label={t('mensa.prevWeek')} disabled={weekIndex <= 0} onClick={() => goWeek(weeks[weekIndex - 1])} />
          <IconButton
            look="box"
            icon="chevron-right"
            label={t('mensa.nextWeek')}
            disabled={weekIndex < 0 || weekIndex >= weeks.length - 1}
            onClick={() => goWeek(weeks[weekIndex + 1])}
          />
        </div>
      </div>

      <div className="mensa__chips" role="group" aria-label={t('mensa.filterBy')}>
        {FILTERS.map((f) => (
          <button
            type="button"
            key={f.id}
            className={cx('mensa__chip', f.id === filter.id && 'mensa__chip--on')}
            aria-pressed={f.id === filter.id}
            onClick={() => setFilterId(f.id)}
          >
            {t(f.label)}
            <span className="mensa__chip-n">{mains.filter((d) => passes(d, f)).length}</span>
          </button>
        ))}
      </div>

      <div className="mensa__days">
        {t('mensa.weekdays').split(',').map((label, i) => {
          const d = fromUtc(toUtc(monday) + i * DAY_MS);
          const entry = byDate.get(d);
          const entryMains = entry?.dishes.filter((x) => !x.side) ?? [];
          const noMatch = entry !== undefined && !entryMains.some((x) => passes(x, filter));
          return (
            <button
              type="button"
              key={d}
              className={cx(
                'mensa__tab',
                d === date && 'mensa__tab--active',
                d === today && 'mensa__tab--today',
                (!entry || noMatch || d < today) && 'mensa__tab--dim'
              )}
              aria-pressed={d === date}
              disabled={!entry}
              onClick={() => onSelect(d)}
            >
              <span className="mensa__tab-top">
                <span className="mensa__tab-num">{Number(d.slice(8))}</span>
                <span className="mensa__tab-name">{label}</span>
              </span>
              <span className="mensa__tab-dots">
                {!entry && <span className="mensa__tab-note">{t('mensa.noMenuTab')}</span>}
                {entry && noMatch && <span className="mensa__tab-note">{t('mensa.noMatchTab')}</span>}
                {entry && !noMatch && dietOf(entryMains.filter((x) => passes(x, filter))).map((k) => <Dot key={k} color={dietColor(k)} size="sm" />)}
                {entry && hasKoeriwerk(entry.dishes) && (
                  <CoursePill color="var(--orange)" className="mensa__koeri" title={t('mensa.koeriTitle')}>
                    [koeri]
                  </CoursePill>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {!day ? (
        <div className="mensa__empty">
          <h3>{t('mensa.noMenuOn', { date: longDate(date) })}</h3>
          <p>{t('mensa.noMenuText')}</p>
          {nextMenu && (
            <button type="button" className="btn btn--primary" onClick={() => onSelect(nextMenu.date)}>
              {t('mensa.nextMenu', { day: utcFormat(nextMenu.date, { weekday: 'long', day: 'numeric' }) })}
            </button>
          )}
        </div>
      ) : (
        <>
          <section className="mensa__section">
            <div className="mensa__dayhead">
              <h3 className="mensa__label">
                {longDate(date)}
                {date === today ? t('mensa.today') : date < today ? t('mensa.past') : ''}
              </h3>
              <span className="mensa__legend">
                {filter.id === 'all' ? t('mensa.mainDishes', { count: mains.length }) : t('mensa.dishesMatch', { shown: shown.length, total: mains.length })}
              </span>
            </div>
            {mains.length === 0 ? (
              <p className="mensa__note">{t('mensa.noMains')}</p>
            ) : shown.length === 0 ? (
              <p className="mensa__empty mensa__empty--small">
                {t('mensa.noFilterDish', { filter: t(filter.label).toLowerCase() })}
              </p>
            ) : (
              <div className="mensa__cards">
                {shown.map((dish, i) => (
                  <DishCard key={`${date}-${dish.category}-${i}`} dish={dish} />
                ))}
              </div>
            )}
          </section>

          {sides.length > 0 && (
            <section className="mensa__sides">
              <div className="mensa__dayhead">
                <h3 className="mensa__label">{t('mensa.sides')}</h3>
                {sidePrice !== null && <span className="mensa__legend">{t('mensa.sidePrice', { price: euro(sidePrice) })}</span>}
              </div>
              <div className="mensa__sides-grid">
                {[...sideGroups].map(([name, items]) => (
                  <div key={name} className="mensa__side-col">
                    <h4 className="mensa__side-name">{name}</h4>
                    <div className="mensa__side-list">
                      {items.map((dish, i) => (
                        <span key={i} className="mensa__side" title={dish.codes.length > 0 ? t('mensa.sideCodes', { codes: dish.codes.join(', ') }) : undefined}>
                          {dish.diet.length > 0 && <Dot color={dietColor(dish.diet[0])} size="sm" />}
                          {dish.title}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <p className="mensa__disclaimer">
            {t('mensa.disclaimer')}
          </p>
        </>
      )}
    </div>
  );
}

/** Shows the student price, the first of the feed's students, staff, guests. */
function DishCard({ dish }: { dish: MensaDish }) {
  const [open, setOpen] = useState(false);
  const [title, ...rest] = dish.title.split(/\s*\|\s*/);
  const price = dish.prices[0];

  return (
    <article className="mensa__dish">
      <div className="mensa__dish-top">
        <span className="mensa__cat">{dish.category}</span>
        <span className="mensa__dish-diet">
          {dish.diet.map((k) => (
            <span key={k} className={`mensa__badge diet-bg--${k}`}>
              <Dot color={dietColor(k)} size="sm" />
              {DIET_LABELS[k]}
            </span>
          ))}
        </span>
      </div>
      <h4 className="mensa__dish-title">{title}</h4>
      {rest.length > 0 && <p className="mensa__dish-with">{rest.join(' · ')}</p>}
      {open && (
        <p className="mensa__codes">{t('mensa.additives', { codes: dish.codes.join(', ') })}</p>
      )}
      <div className="mensa__dish-foot">
        <span className="mensa__price">{price === null ? '–' : euro(price)}</span>
        {dish.codes.length > 0 && (
          <button type="button" className="ghost-btn mensa__allergens" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t('mensa.allergens')}
            <Icon name="chevron-down" size={12} />
          </button>
        )}
      </div>
    </article>
  );
}
