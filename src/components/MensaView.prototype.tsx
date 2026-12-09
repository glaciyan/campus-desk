/**
 * PROTOTYPE: throwaway redesigns of the Mensa page. Not production code.
 *
 * Question: what should the Mensa page look like? Three structurally different
 * layouts on the existing Mensa page, switchable via `?variant=` (A = the
 * current page) and the floating bar at the bottom (or ← / →).
 *
 *   B  Week grid    serving lines × weekdays, the whole week at a glance
 *   C  Menu board   one day as a printed menu, a week rail on the side
 *   D  Stream       every upcoming day in one scroll, dishes as diet tiles
 *
 * Strings that the real page lacks are hard-coded English (prototype only).
 * Delete this file, its CSS and the hook in MensaView.tsx once a variant wins.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MensaDay, MensaDish, MensaMenu } from '../../shared/mensa';
import { t } from '../i18n';
import { cx } from '../lib/cx';
import { DAY_MS } from '../lib/dates';
import { berlinToday } from '../lib/mensa';
import { DIET_EMOJI, DIET_LABELS } from './DietIcon';
import Dot from './Dot';
import IconButton from './IconButton';
import Select from './Select';
import {
  FILTERS,
  MensaSwitch,
  dietColor,
  euro,
  fromUtc,
  hasKoeriwerk,
  initialDate,
  isoWeek,
  longDate,
  mondayOf,
  passes,
  sideGroup,
  toUtc,
  updatedLabel,
  utcFormat,
  weekRange,
  type Filter,
} from './MensaView';
import './MensaView.prototype.css';

// ---------- variant state (URL ?variant=) ----------

const VARIANTS = [
  { key: 'A', name: 'Current' },
  { key: 'B', name: 'Week grid' },
  { key: 'C', name: 'Menu board' },
  { key: 'D', name: 'Stream' },
] as const;
type VariantKey = (typeof VARIANTS)[number]['key'];

const variantListeners = new Set<() => void>();
const readVariant = (): VariantKey => {
  const v = new URLSearchParams(location.search).get('variant')?.toUpperCase();
  return VARIANTS.find((x) => x.key === v)?.key ?? 'A';
};
function setVariant(key: VariantKey) {
  const url = new URL(location.href);
  url.searchParams.set('variant', key);
  history.replaceState(history.state, '', url);
  variantListeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  variantListeners.add(l);
  return () => void variantListeners.delete(l);
};

export function usePrototypeVariant(): VariantKey {
  return useSyncExternalStore(subscribe, readVariant);
}

/** Dev server and the preview Worker only; production never shows the bar. */
const SHOW_SWITCHER = import.meta.env.DEV || location.hostname.includes('preview');

export function PrototypeSwitcher() {
  const current = usePrototypeVariant();
  const index = VARIANTS.findIndex((v) => v.key === current);
  const go = (step: number) => setVariant(VARIANTS[(index + step + VARIANTS.length) % VARIANTS.length].key);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, [contenteditable="true"]')) return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!SHOW_SWITCHER) return null;
  return (
    <div className="mproto-switch" role="toolbar" aria-label="Prototype variants">
      <button type="button" onClick={() => go(-1)} aria-label="Previous variant">
        ‹
      </button>
      <span>
        <b>{current}</b> {VARIANTS[index].name}
        <small>
          {index + 1}/{VARIANTS.length}
        </small>
      </span>
      <button type="button" onClick={() => go(1)} aria-label="Next variant">
        ›
      </button>
    </div>
  );
}

// ---------- shared bits ----------

interface Props {
  menu: MensaMenu;
  selected: string | null;
  onSelect: (date: string) => void;
}

export function MensaPrototype(props: Props) {
  const variant = usePrototypeVariant();
  if (variant === 'B') return <WeekGrid {...props} />;
  if (variant === 'C') return <MenuBoard {...props} />;
  return <Stream {...props} />;
}

const mainsOf = (day: MensaDay | undefined) => day?.dishes.filter((d) => !d.side) ?? [];
const sidesOf = (day: MensaDay | undefined) => day?.dishes.filter((d) => d.side) ?? [];
const splitTitle = (dish: MensaDish) => {
  const [title, ...rest] = dish.title.split(/\s*\|\s*/);
  return { title, rest: rest.join(' · ') };
};
const weekdays = () => t('mensa.weekdays').split(',');
const weekDates = (monday: string) => [0, 1, 2, 3, 4].map((i) => fromUtc(toUtc(monday) + i * DAY_MS));

function FilterChips({ filter, setFilter, count }: { filter: Filter; setFilter: (f: Filter) => void; count?: (f: Filter) => number }) {
  return (
    <div className="mensa__chips" role="group" aria-label={t('mensa.filterBy')}>
      {FILTERS.map((f) => (
        <button
          type="button"
          key={f.id}
          className={cx('mensa__chip', f.id === filter.id && 'mensa__chip--on')}
          aria-pressed={f.id === filter.id}
          onClick={() => setFilter(f)}
        >
          {t(f.label)}
          {count && <span className="mensa__chip-n">{count(f)}</span>}
        </button>
      ))}
    </div>
  );
}

function DietDots({ dish }: { dish: MensaDish }) {
  return (
    <span className="mproto-dots" title={dish.diet.map((k) => DIET_LABELS[k]).join(', ')}>
      {dish.diet.map((k) => (
        <Dot key={k} color={dietColor(k)} size="sm" />
      ))}
    </span>
  );
}

function relativeDay(date: string, today: string): string {
  const diff = Math.round((toUtc(date) - toUtc(today)) / DAY_MS);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
}

// ---------- B: Week grid ----------

/** Serving lines as rows, weekdays as columns: compare the whole week in one look. */
function WeekGrid({ menu, selected, onSelect }: Props) {
  const [filter, setFilter] = useState<Filter>(FILTERS[0]);
  const byDate = new Map(menu.days.map((d) => [d.date, d]));
  const weeks = [...new Set(menu.days.map((d) => mondayOf(d.date)))].sort();
  const date = selected ?? initialDate(menu.days);
  const monday = mondayOf(date);
  const weekIndex = weeks.indexOf(monday);
  const today = berlinToday();
  const dates = weekDates(monday);

  // Serving lines in the order the feed lists them, across the week.
  const lines: string[] = [];
  for (const d of dates) for (const dish of mainsOf(byDate.get(d))) if (!lines.includes(dish.category)) lines.push(dish.category);

  const goWeek = (target: string | undefined) => {
    const first = target && menu.days.find((d) => mondayOf(d.date) === target);
    if (first) onSelect(first.date);
  };

  return (
    <div className="mensa mproto-grid">
      <div className="mensa__head">
        <div>
          <MensaSwitch />
          <p className="mensa__sub">{t('mensa.sub', { week: isoWeek(monday), range: weekRange(monday), updated: updatedLabel(menu.fetchedAt) })}</p>
        </div>
        <div className="mensa__weeknav">
          <FilterChips filter={filter} setFilter={setFilter} />
          <IconButton look="box" icon="chevron-left" label={t('mensa.prevWeek')} disabled={weekIndex <= 0} onClick={() => goWeek(weeks[weekIndex - 1])} />
          <IconButton look="box" icon="chevron-right" label={t('mensa.nextWeek')} disabled={weekIndex >= weeks.length - 1} onClick={() => goWeek(weeks[weekIndex + 1])} />
        </div>
      </div>

      <div className="mproto-grid__table" style={{ gridTemplateColumns: `minmax(96px, 0.7fr) repeat(5, minmax(0, 1fr))` }}>
        <div className="mproto-grid__corner" />
        {dates.map((d, i) => (
          <button
            type="button"
            key={d}
            className={cx('mproto-grid__day', d === date && 'is-sel', d === today && 'is-today', d < today && 'is-past')}
            onClick={() => byDate.has(d) && onSelect(d)}
          >
            <span>{weekdays()[i]}</span>
            <b>{Number(d.slice(8))}</b>
            {byDate.get(d) && hasKoeriwerk(byDate.get(d)!.dishes) && <i className="mproto-grid__koeri">[koeri]</i>}
          </button>
        ))}

        {lines.map((line) => (
          <Row key={line} label={line}>
            {dates.map((d) => {
              const day = byDate.get(d);
              const dishes = mainsOf(day).filter((x) => x.category === line);
              return (
                <div key={d} className={cx('mproto-grid__cell', d === date && 'is-sel', d < today && 'is-past', !day && 'is-closed')} onClick={() => day && onSelect(d)}>
                  {!day ? null : dishes.length === 0 ? (
                    <span className="mproto-grid__none">–</span>
                  ) : (
                    dishes.map((dish, i) => {
                      const { title } = splitTitle(dish);
                      return (
                        <div key={i} className={cx('mproto-grid__dish', !passes(dish, filter) && 'is-off')}>
                          <span className="mproto-grid__title">{title}</span>
                          <span className="mproto-grid__meta">
                            <DietDots dish={dish} />
                            <span className="mproto-grid__price">{dish.prices[0] === null ? '' : euro(dish.prices[0])}</span>
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </Row>
        ))}

        <Row label={t('mensa.sides')} muted>
          {dates.map((d) => {
            const day = byDate.get(d);
            return (
              <div key={d} className={cx('mproto-grid__cell mproto-grid__cell--sides', d === date && 'is-sel', d < today && 'is-past', !day && 'is-closed')}>
                {sidesOf(day).map((s, i) => (
                  <span key={i}>{splitTitle(s).title}</span>
                ))}
              </div>
            );
          })}
        </Row>
      </div>
      <p className="mensa__disclaimer">{t('mensa.disclaimer')}</p>
    </div>
  );
}

function Row({ label, muted, children }: { label: string; muted?: boolean; children: React.ReactNode }) {
  return (
    <>
      <div className={cx('mproto-grid__line', muted && 'is-muted')}>{label}</div>
      {children}
    </>
  );
}

// ---------- C: Menu board ----------

/** One day read like a printed menu (title … price), with the week as a rail. */
function MenuBoard({ menu, selected, onSelect }: Props) {
  const [filter, setFilter] = useState<Filter>(FILTERS[0]);
  const [codesFor, setCodesFor] = useState<number | null>(null);
  const date = selected ?? initialDate(menu.days);
  const index = menu.days.findIndex((d) => d.date === date);
  const day = menu.days[index];
  const today = berlinToday();
  const mains = mainsOf(day);
  const shown = mains.filter((d) => passes(d, filter));
  const groups = new Map<string, MensaDish[]>();
  for (const s of sidesOf(day)) groups.set(sideGroup(s.category), [...(groups.get(sideGroup(s.category)) ?? []), s]);

  useEffect(() => setCodesFor(null), [date]);

  return (
    <div className="mensa mproto-board">
      <div className="mproto-board__main">
        <div className="mproto-board__top">
          <MensaSwitch />
          <div className="mproto-board__filter">
            <Select compact value={filter.id} options={FILTERS.map((f) => ({ value: f.id, label: t(f.label) }))} onChange={(id) => setFilter(FILTERS.find((f) => f.id === id)!)} trigger={{ 'aria-label': t('mensa.filterBy') }} />
          </div>
        </div>

        <header className="mproto-board__day">
          <IconButton look="box" icon="chevron-left" label="Previous day" disabled={index <= 0} onClick={() => onSelect(menu.days[index - 1].date)} />
          <div>
            <p className="mproto-board__rel">{relativeDay(date, today)}</p>
            <h2>{longDate(date)}</h2>
          </div>
          <IconButton look="box" icon="chevron-right" label="Next day" disabled={index >= menu.days.length - 1} onClick={() => onSelect(menu.days[index + 1].date)} />
        </header>

        {shown.length === 0 ? (
          <p className="mensa__note">{t('mensa.noFilterDish', { filter: t(filter.label).toLowerCase() })}</p>
        ) : (
          <ol className="mproto-board__list">
            {shown.map((dish, i) => {
              const { title, rest } = splitTitle(dish);
              return (
                <li key={`${date}-${i}`} className="mproto-board__item">
                  <span className="mproto-board__emoji" aria-hidden>
                    {dish.diet.map((k) => DIET_EMOJI[k]).join('') || '·'}
                  </span>
                  <div className="mproto-board__body">
                    <span className="mproto-board__cat">{dish.category}</span>
                    <div className="mproto-board__line">
                      <h3>{title}</h3>
                      <span className="mproto-board__leader" />
                      <span className="mproto-board__price">{dish.prices[0] === null ? '–' : euro(dish.prices[0])}</span>
                    </div>
                    {rest && <p className="mproto-board__with">{rest}</p>}
                    {dish.codes.length > 0 && (
                      <button type="button" className="mproto-board__codes" onClick={() => setCodesFor(codesFor === i ? null : i)}>
                        {codesFor === i ? t('mensa.additives', { codes: dish.codes.join(', ') }) : `${t('mensa.allergens')} (${dish.codes.length})`}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {groups.size > 0 && (
          <section className="mproto-board__sides">
            {[...groups].map(([name, items]) => (
              <p key={name}>
                <b>{name}</b> {items.map((s) => splitTitle(s).title).join(' · ')}
              </p>
            ))}
          </section>
        )}
        <p className="mensa__disclaimer">{t('mensa.disclaimer')}</p>
      </div>

      <aside className="mproto-board__rail">
        <h4 className="mensa__label">This week &amp; next</h4>
        {menu.days.map((d) => {
          const m = mainsOf(d).filter((x) => passes(x, filter));
          return (
            <button type="button" key={d.date} className={cx('mproto-board__railday', d.date === date && 'is-sel', d.date < today && 'is-past')} onClick={() => onSelect(d.date)}>
              <span className="mproto-board__raildate">
                <b>{utcFormat(d.date, { weekday: 'short' })}</b> {utcFormat(d.date, { day: 'numeric', month: 'short' })}
                {d.date === today && <em>today</em>}
              </span>
              <span className="mproto-board__railpeek">{m[0] ? splitTitle(m[0]).title : t('mensa.noMatchTab')}</span>
              <span className="mproto-board__railmore">
                {m.slice(0, 6).map((x, i) => (
                  <Dot key={i} color={x.diet[0] ? dietColor(x.diet[0]) : undefined} size="sm" />
                ))}
                {m.length > 1 && <small>+{m.length - 1}</small>}
              </span>
            </button>
          );
        })}
      </aside>
    </div>
  );
}

// ---------- D: Stream ----------

/** Every day from today on in one scroll; dishes are tiles tinted by their diet. */
function Stream({ menu, selected, onSelect }: Props) {
  const [filter, setFilter] = useState<Filter>(FILTERS[0]);
  const [showPast, setShowPast] = useState(false);
  const today = berlinToday();
  const days = menu.days.filter((d) => showPast || d.date >= today);
  const refs = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    if (selected) refs.current.get(selected)?.scrollIntoView({ block: 'start' });
    // Only on mount: scrolling must not fight the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mensa mproto-stream">
      <div className="mproto-stream__bar">
        <MensaSwitch />
        <FilterChips filter={filter} setFilter={setFilter} />
        <button type="button" className="ghost-btn mproto-stream__past" onClick={() => setShowPast(!showPast)}>
          {showPast ? 'Hide past days' : 'Show past days'}
        </button>
      </div>

      {days.map((day) => {
        const mains = mainsOf(day);
        const shown = mains.filter((d) => passes(d, filter));
        const sides = sidesOf(day);
        return (
          <section
            key={day.date}
            ref={(el) => void (el ? refs.current.set(day.date, el) : refs.current.delete(day.date))}
            className={cx('mproto-stream__day', day.date < today && 'is-past', day.date === selected && 'is-sel')}
          >
            <h3 className="mproto-stream__head" onClick={() => onSelect(day.date)}>
              <span className="mproto-stream__rel">{relativeDay(day.date, today)}</span>
              <span className="mproto-stream__date">{longDate(day.date)}</span>
              {hasKoeriwerk(day.dishes) && <span className="mproto-stream__koeri">[koeri]werk</span>}
              <span className="mproto-stream__count">
                {filter.id === 'all' ? t('mensa.mainDishes', { count: mains.length }) : t('mensa.dishesMatch', { shown: shown.length, total: mains.length })}
              </span>
            </h3>
            <div className="mproto-stream__tiles">
              {shown.map((dish, i) => {
                const { title, rest } = splitTitle(dish);
                const diet = dish.diet[0];
                return (
                  <article key={i} className="mproto-stream__tile" style={diet ? { ['--tile-ink' as string]: dietColor(diet) } : undefined}>
                    <span className="mproto-stream__cat">{dish.category}</span>
                    <h4>{title}</h4>
                    {rest && <p>{rest}</p>}
                    <footer>
                      <span>{dish.diet.map((k) => DIET_LABELS[k]).join(' · ')}</span>
                      <b>{dish.prices[0] === null ? '–' : euro(dish.prices[0])}</b>
                    </footer>
                  </article>
                );
              })}
              {shown.length === 0 && <p className="mensa__note">{t('mensa.noFilterDish', { filter: t(filter.label).toLowerCase() })}</p>}
            </div>
            {sides.length > 0 && (
              <details className="mproto-stream__sides">
                <summary>
                  {t('mensa.sides')} · {sides.length}
                </summary>
                <p>{sides.map((s) => splitTitle(s).title).join(' · ')}</p>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}
