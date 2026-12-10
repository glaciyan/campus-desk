import { t } from '../i18n';
import { MENSAS } from '../../shared/mensa';
import { berlinToday, useMensa } from '../lib/mensa';
import { DIET_EMOJI } from './DietIcon';
import Icon from './Icons';

const price = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/**
 * Today's menu of the chosen canteen (main dishes only) under the sidebar's Mensa link. Nothing
 * at all on days without one (weekends, holidays), while loading or when the
 * feed fails. A dish opens the Mensa view on today.
 */
export default function SidebarMensa({ onOpen }: { onOpen: (date: string) => void }) {
  const { result, mensa } = useMensa();
  const today = berlinToday();
  const day = result.state === 'ready' ? result.menu.days.find((d) => d.date === today) : undefined;
  const dishes = day?.dishes.filter((d) => !d.side) ?? [];
  if (dishes.length === 0) return null;

  return (
    <div className="sidebar__label today">
      <p className="sidebar__section-title today__menu-title">{t('sidebar.menu', { canteen: MENSAS.find((m) => m.id === mensa)?.short ?? '' })}</p>
      {dishes.map((dish, i) => (
        <button
          type="button"
          key={`${dish.category}-${i}`}
          className="nav-item today__item today__item--dish"
          onClick={() => onOpen(today)}
          title={`${dish.category}: ${dish.title}`}
        >
          <span className="today__emoji">{dish.diet.length > 0 ? DIET_EMOJI[dish.diet[0]] : <Icon name="mensa" size={13} />}</span>
          <span className="today__text">{dish.title}</span>
          {dish.prices[0] !== null && <span className="today__price">{price(dish.prices[0])}</span>}
        </button>
      ))}
    </div>
  );
}
