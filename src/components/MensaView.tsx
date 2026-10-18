import { useEffect, useMemo } from 'react';
import type { DietKey, MensaDay, MensaDish, MensaMenu } from '../../shared/mensa';
import { ISLAND, notify } from '../jobs';
import { berlinToday, useMensa } from '../lib/mensa';
import DietIcon, { DIET_ORDER } from './DietIcon';
import Icon from './Icons';
import CoursePill from './CoursePill';

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
const DAY_MS = 86_400_000;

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

function longDate(date: string): string {
  return new Date(toUtc(date)).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/** How long the "feed unreachable" notice stays in the island. */
const STALE_NOTICE_MS = 6000;

const euro = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

function priceParts(prices: MensaDish['prices']) {
  const [students, ...others] = prices;
  return {
    main: students === null ? null : euro(students),
    // Staff and guest prices without the currency sign, like the design.
    rest: others.filter((p): p is number => p !== null).map((p) => euro(p).replace(' €', '')),
  };
}

const hasKoeriwerk = (dishes: MensaDay['dishes']) =>
  dishes.some((d) => /\[koeri\]\s*werk/i.test(d.title));

function dietOf(dishes: MensaDish[]): DietKey[] {
  const present = new Set(dishes.flatMap((d) => d.diet));
  return DIET_ORDER.filter((k) => present.has(k));
}

/** "Sättigung II" -> "Sättigung": numbered lines of one kind share a column. */
const sideGroup = (category: string) => category.replace(/\s+[IVX]+$/, '') || 'Other';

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
  if (result.state === 'idle' || result.state === 'loading') {
    return <p className="mensa__note">Loading the menu…</p>;
  }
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

function MensaMenuView({
  menu,
  selected,
  onSelect,
}: {
  menu: MensaMenu;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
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

  const mains = day?.dishes.filter((d) => !d.side) ?? [];
  const sides = day?.dishes.filter((d) => d.side) ?? [];
  const sideGroups = new Map<string, MensaDish[]>();
  for (const dish of sides) {
    const key = sideGroup(dish.category);
    sideGroups.set(key, [...(sideGroups.get(key) ?? []), dish]);
  }
  const sidePrices = new Set(sides.map((d) => d.prices.join('|')));
  const sidePrice = sidePrices.size === 1 ? priceParts(sides[0].prices) : null;

  return (
    <div className="mensa">
      <div className="mensa__head">
        <div>
          <h2 className="mensa__title">HTWG Konstanz</h2>
          <p className="mensa__kicker">Week {isoWeek(monday)}</p>
        </div>
        <div className="mensa__weeknav">
          <span className="mensa__legend">Prices: students · staff · guests</span>
          <button type="button" className="btn" onClick={() => onSelect(initialDate(menu.days))}>
            Today
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous week"
            disabled={weekIndex <= 0}
            onClick={() => goWeek(weeks[weekIndex - 1])}
          >
            <Icon name="chevron-left" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Next week"
            disabled={weekIndex < 0 || weekIndex >= weeks.length - 1}
            onClick={() => goWeek(weeks[weekIndex + 1])}
          >
            <Icon name="chevron-right" />
          </button>
        </div>
      </div>

      <div className="mensa__days">
        {WEEKDAYS.map((label, i) => {
          const d = fromUtc(toUtc(monday) + i * DAY_MS);
          const entry = byDate.get(d);
          const diet = entry ? dietOf(entry.dishes.filter((x) => !x.side)) : [];
          return (
            <button
              type="button"
              key={d}
              className={`mensa__day${d === date ? ' mensa__day--active' : ''}${
                d === today ? ' mensa__day--today' : ''
              }`}
              aria-pressed={d === date}
              disabled={!entry}
              onClick={() => onSelect(d)}
            >
              <span className="mensa__day-top">
                <span className="mensa__day-num">{Number(d.slice(8))}</span>
                <span className="mensa__day-name">{label}</span>
                {entry && hasKoeriwerk(entry.dishes) && (
                  <CoursePill color="var(--orange)" className="mensa__koeri" title="[koeri]werk is on the menu">
                    [koeri]
                  </CoursePill>
                )}
              </span>
              <span className="mensa__day-diet">
                {entry ? diet.map((k) => <DietIcon key={k} diet={k} />) : <span>No menu</span>}
              </span>
            </button>
          );
        })}
      </div>

      {!day ? (
        <p className="mensa__note">The Mensa has no menu for {longDate(date)}.</p>
      ) : (
        <>
          <section className="mensa__section">
            <h3 className="mensa__label">Main dishes · {longDate(date)}</h3>
            {mains.length === 0 ? (
              <p className="mensa__note">No main dishes listed for this day.</p>
            ) : (
              <ul className="mensa__list">
                {mains.map((dish, i) => {
                  const price = priceParts(dish.prices);
                  return (
                    <li key={i} className="mensa__dish">
                      <span className="mensa__cat">{dish.category}</span>
                      <span className="mensa__dish-diet">
                        {dish.diet.map((k) => (
                          <span key={k} className={`mensa__badge diet-bg--${k}`}>
                            <DietIcon diet={k} size={24} />
                          </span>
                        ))}
                      </span>
                      <span className="mensa__dish-body">
                        <span className="mensa__dish-title">{dish.title.replace(/\s*\|\s*/g, ' / ')}</span>
                        {dish.codes.length > 0 && (
                          <span className="mensa__codes">Codes: {dish.codes.join(', ')}</span>
                        )}
                      </span>
                      <span className="mensa__price">
                        {price.main && <span className="mensa__price-main">{price.main}</span>}
                        {price.rest.length > 0 && (
                          <span className="mensa__price-rest">{price.rest.join(' · ')}</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {sides.length > 0 && (
            <section className="mensa__section">
              <div className="mensa__sides-head">
                <h3 className="mensa__label">Sides</h3>
                {sidePrice?.main && (
                  <span className="mensa__legend">
                    {[`${sidePrice.main} each`, ...sidePrice.rest].join(' · ')}
                  </span>
                )}
              </div>
              <div className="mensa__sides">
                {[...sideGroups].map(([name, items]) => (
                  <div key={name} className="mensa__side-col">
                    <h4 className="mensa__label">{name}</h4>
                    {items.map((dish, i) => (
                      <div key={i} className="mensa__side">
                        {dish.diet.length > 0 && <DietIcon diet={dish.diet[0]} />}
                        <span>
                          {dish.title}
                          {dish.codes.length > 0 && (
                            <span className="mensa__codes"> · {dish.codes.join(', ')}</span>
                          )}
                        </span>
                      </div>
                    ))}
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
