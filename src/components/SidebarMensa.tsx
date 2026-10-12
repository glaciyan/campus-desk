import { berlinToday, useMensa } from '../lib/mensa';
import { DIET_EMOJI } from './DietIcon';
import Icon from './Icons';

const price = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/** Short name of a menu day relative to today (Berlin dates, like the feed). */
function menuDayLabel(date: string, today: string): string {
  const diff = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (diff === 1) return 'Tomorrow';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long' });
}

/**
 * The next Mensa menu (main dishes only) under the sidebar's Mensa link: today
 * on weekdays, Monday at the weekend. A dish opens the Mensa view on its day.
 */
export default function SidebarMensa({ onOpen }: { onOpen: (date: string) => void }) {
  const { result } = useMensa();
  const today = berlinToday();
  const day = result.state === 'ready' ? result.menu.days.find((d) => d.date >= today && d.dishes.length > 0) : undefined;
  const dishes = day?.dishes.filter((d) => !d.side) ?? [];

  return (
    <div className="sidebar__label today">
      <p className="sidebar__section-title today__menu-title">
        Menu {day && day.date !== today && <span className="today__menu-day">{menuDayLabel(day.date, today)}</span>}
      </p>
      {day &&
        dishes.map((dish, i) => (
          <button
            type="button"
            key={`${dish.category}-${i}`}
            className="nav-item today__item"
            onClick={() => onOpen(day.date)}
            title={`${dish.category}: ${dish.title}`}
          >
            <span className="today__emoji">{dish.diet.length > 0 ? DIET_EMOJI[dish.diet[0]] : <Icon name="mensa" size={13} />}</span>
            <span className="today__text">{dish.title}</span>
            {dish.prices[0] !== null && <span className="today__price">{price(dish.prices[0])}</span>}
          </button>
        ))}
      {result.state === 'ready' && dishes.length === 0 && <p className="sidebar__empty">No menu this week.</p>}
      {(result.state === 'loading' || result.state === 'idle') && <p className="sidebar__empty">Loading menu…</p>}
      {result.state === 'error' && <p className="sidebar__empty">Menu unavailable.</p>}
    </div>
  );
}
