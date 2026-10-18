import { useEffect, useMemo, useState } from 'react';
import type { DietKey, MensaDay, MensaDish, MensaMenu } from '../../shared/mensa';
import { ISLAND, notify } from '../jobs';
import { cx } from '../lib/cx';
import { DAY_MS } from '../lib/dates';
import { berlinToday, useMensa } from '../lib/mensa';
import { storageGet, storageSet } from '../lib/storage';
import { MEAT, matchesDiet } from '../search/mensaQuery';
import { DIET_LABELS, DIET_ORDER } from './DietIcon';
import CoursePill from './CoursePill';
import Dot from './Dot';
import IconButton from './IconButton';
import Icon from './Icons';

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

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
  new Date(toUtc(date)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });

const longDate = (date: string) => utcFormat(date, { weekday: 'long', day: 'numeric', month: 'long' });

/** "19–23 Oct", or "29 Sep – 2 Oct" across a month change. */
function weekRange(monday: string): string {
  const friday = fromUtc(toUtc(monday) + 4 * DAY_MS);
  const [from, to] = [monday, friday].map((d) => utcFormat(d, { day: 'numeric', month: 'short' }));
  return from.split(' ')[1] === to.split(' ')[1] ? `${from.split(' ')[0]}–${to}` : `${from} – ${to}`;
}

/** "today 08:14" for a fetch from today (Berlin), else the date. */
function updatedLabel(fetchedAt: number): string {
  const at = new Date(fetchedAt);
  const berlin = { timeZone: 'Europe/Berlin' };
  if (at.toLocaleDateString('en-CA', berlin) === berlinToday()) {
    return `today ${at.toLocaleTimeString('en-GB', { ...berlin, hour: '2-digit', minute: '2-digit' })}`;
  }
  return at.toLocaleDateString('en-GB', { ...berlin, day: 'numeric', month: 'short' });
}

/** How long the "feed unreachable" notice stays in the island. */
const STALE_NOTICE_MS = 6000;

const euro = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/** Prices in the feed are students, staff, guests, in that order. */
const AUDIENCES = ['Students', 'Staff', 'Guests'];
const AUDIENCE_KEY = 'study-kanban.mensaPrice';

function storedAudience(): number {
  const index = Number(storageGet(AUDIENCE_KEY));
  return Number.isInteger(index) && index >= 0 && index < AUDIENCES.length ? index : 0;
}

/** Vegan counts as vegetarian (see `matchesDiet`); an empty list matches every dish. */
const FILTERS: { id: string; label: string; diets: DietKey[] }[] = [
  { id: 'all', label: 'All', diets: [] },
  { id: 'vegetarian', label: 'Vegetarian', diets: ['vegetarian'] },
  { id: 'vegan', label: 'Vegan', diets: ['vegan'] },
  { id: 'meat', label: 'Meat', diets: MEAT },
  { id: 'fish', label: 'Fish', diets: ['fish'] },
];

type Filter = (typeof FILTERS)[number];

const passes = (dish: MensaDish, filter: Filter) => filter.diets.length === 0 || matchesDiet(dish, filter.diets);

const hasKoeriwerk = (dishes: MensaDay['dishes']) =>
  dishes.some((d) => /\[koeri\]\s*werk/i.test(d.title));

function dietOf(dishes: MensaDish[]): DietKey[] {
  const present = new Set(dishes.flatMap((d) => d.diet));
  return DIET_ORDER.filter((k) => present.has(k));
}

/** "Sättigung II" -> "Sättigung": numbered lines of one kind share a group. */
const sideGroup = (category: string) => category.replace(/\s+[IVX]+$/, '') || 'Other';

const dietColor = (diet: DietKey) => `var(--diet-${diet})`;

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
      <div className="mensa__note">
        <p>The Mensa menu could not be loaded.</p>
        <button type="button" className="btn btn--small" onClick={refresh}>
          Try again
        </button>
      </div>
    );
  }
  return <MensaMenuView menu={result.menu} selected={selected} onSelect={onSelect} />;
}

/** The final layout in gray, so nothing jumps when the menu arrives. */
function MensaSkeleton() {
  return (
    <div className="mensa" role="status" aria-label="Loading the menu">
      <div className="mensa__days">
        {WEEKDAYS.map((d) => (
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
  const [audience, setAudience] = useState(storedAudience);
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
    const saved = new Date(menu.fetchedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    notify({ heading: 'Mensa feed unreachable', message: `Showing the menu saved on ${saved}`, icon: 'alert', short: 'Stale', color: ISLAND.amber, ms: STALE_NOTICE_MS });
  }, [menu.stale, menu.fetchedAt]);

  const goWeek = (target: string | undefined) => {
    if (!target) return;
    const first = menu.days.find((d) => mondayOf(d.date) === target);
    if (first) onSelect(first.date);
  };

  const pickAudience = (index: number) => {
    setAudience(index);
    storageSet(AUDIENCE_KEY, String(index));
  };

  const mains = day?.dishes.filter((d) => !d.side) ?? [];
  const shown = mains.filter((d) => passes(d, filter));
  const sides = day?.dishes.filter((d) => d.side) ?? [];
  const sideGroups = new Map<string, MensaDish[]>();
  for (const dish of sides) {
    const key = sideGroup(dish.category);
    sideGroups.set(key, [...(sideGroups.get(key) ?? []), dish]);
  }
  const sidePrices = new Set(sides.map((d) => d.prices[audience]));
  const sidePrice = sidePrices.size === 1 ? [...sidePrices][0] : null;
  const nextMenu = menu.days.find((d) => d.date > date && d.dishes.some((x) => !x.side));

  return (
    <div className="mensa">
      <div className="mensa__head">
        <div>
          <h2 className="mensa__title">HTWG Konstanz</h2>
          <p className="mensa__sub">
            Week {isoWeek(monday)} · {weekRange(monday)} · updated {updatedLabel(menu.fetchedAt)}
          </p>
        </div>
        <div className="mensa__weeknav">
          <button type="button" className="btn" onClick={() => onSelect(initialDate(menu.days))}>
            Today
          </button>
          <IconButton look="box" icon="chevron-left" label="Previous week" disabled={weekIndex <= 0} onClick={() => goWeek(weeks[weekIndex - 1])} />
          <IconButton
            look="box"
            icon="chevron-right"
            label="Next week"
            disabled={weekIndex < 0 || weekIndex >= weeks.length - 1}
            onClick={() => goWeek(weeks[weekIndex + 1])}
          />
        </div>
      </div>

      <div className="mensa__bar">
        <div className="mensa__chips" role="group" aria-label="Filter by diet">
          {FILTERS.map((f) => (
            <button
              type="button"
              key={f.id}
              className={cx('mensa__chip', f.id === filter.id && 'mensa__chip--on')}
              aria-pressed={f.id === filter.id}
              onClick={() => setFilterId(f.id)}
            >
              {f.label}
              <span className="mensa__chip-n">{mains.filter((d) => passes(d, f)).length}</span>
            </button>
          ))}
        </div>
        <div className="mensa__audience">
          <span className="mensa__legend">Price for</span>
          <div className="mensa__seg" role="group" aria-label="Price for">
            {AUDIENCES.map((label, i) => (
              <button
                type="button"
                key={label}
                className={cx('mensa__seg-btn', i === audience && 'mensa__seg-btn--on')}
                aria-pressed={i === audience}
                onClick={() => pickAudience(i)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mensa__days">
        {WEEKDAYS.map((label, i) => {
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
                {entry && hasKoeriwerk(entry.dishes) && (
                  <CoursePill color="var(--orange)" className="mensa__koeri" title="[koeri]werk is on the menu">
                    [koeri]
                  </CoursePill>
                )}
              </span>
              <span className="mensa__tab-dots">
                {!entry && <span className="mensa__tab-note">No menu</span>}
                {entry && noMatch && <span className="mensa__tab-note">No match</span>}
                {entry && !noMatch && dietOf(entryMains.filter((x) => passes(x, filter))).map((k) => <Dot key={k} color={dietColor(k)} size="sm" />)}
              </span>
            </button>
          );
        })}
      </div>

      {!day ? (
        <div className="mensa__empty">
          <h3>No menu on {longDate(date)}</h3>
          <p>The Mensa has not published this day yet, or it is closed. Menus usually appear a few days ahead.</p>
          {nextMenu && (
            <button type="button" className="btn btn--primary" onClick={() => onSelect(nextMenu.date)}>
              Next menu: {utcFormat(nextMenu.date, { weekday: 'long', day: 'numeric' })}
            </button>
          )}
        </div>
      ) : (
        <>
          <section className="mensa__section">
            <div className="mensa__dayhead">
              <h3 className="mensa__label">
                {longDate(date)}
                {date === today ? ' · today' : date < today ? ' · past' : ''}
              </h3>
              <span className="mensa__legend">
                {filter.id === 'all' ? `${mains.length} main dishes` : `${shown.length} of ${mains.length} dishes match`}
              </span>
            </div>
            {mains.length === 0 ? (
              <p className="mensa__note">No main dishes listed for this day.</p>
            ) : shown.length === 0 ? (
              <p className="mensa__empty mensa__empty--small">
                No {filter.label.toLowerCase()} dish on this day. Days with a match stay bright above.
              </p>
            ) : (
              <div className="mensa__cards">
                {shown.map((dish, i) => (
                  <DishCard key={`${date}-${dish.category}-${i}`} dish={dish} audience={audience} />
                ))}
              </div>
            )}
          </section>

          {sides.length > 0 && (
            <section className="mensa__sides">
              <div className="mensa__dayhead">
                <h3 className="mensa__label">Sides</h3>
                {sidePrice !== null && <span className="mensa__legend">{euro(sidePrice)} each</span>}
              </div>
              <div className="mensa__sides-grid">
                {[...sideGroups].map(([name, items]) => (
                  <div key={name} className="mensa__side-col">
                    <h4 className="mensa__side-name">{name}</h4>
                    <div className="mensa__side-list">
                      {items.map((dish, i) => (
                        <span key={i} className="mensa__side" title={dish.codes.length > 0 ? `Codes: ${dish.codes.join(', ')}` : undefined}>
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
            Icons and additive/allergen codes come from the Seezeit feed and may be incomplete.
            Please confirm allergens with the Mensa staff.
          </p>
        </>
      )}
    </div>
  );
}

function DishCard({ dish, audience }: { dish: MensaDish; audience: number }) {
  const [open, setOpen] = useState(false);
  const [title, ...rest] = dish.title.split(/\s*\|\s*/);
  const price = dish.prices[audience];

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
        <p className="mensa__codes">Additives and allergens: {dish.codes.join(', ')}. Confirm with the Mensa staff.</p>
      )}
      <div className="mensa__dish-foot">
        <span className="mensa__price">{price === null ? '–' : euro(price)}</span>
        {dish.codes.length > 0 && (
          <button type="button" className="ghost-btn mensa__allergens" aria-expanded={open} onClick={() => setOpen(!open)}>
            Allergens
            <Icon name="chevron-down" size={12} />
          </button>
        )}
      </div>
    </article>
  );
}
