import { locale, t } from '../../i18n';
import { DIET_EMOJI } from '../../components/DietIcon';
import Icon from '../../components/Icons';
import { getMensaChoice, useMensa } from '../../lib/mensa';
import { isRemoteConfigured } from '../../lib/remote';
import { MENSAS, type MensaDay } from '../../../shared/mensa';
import { searchMensa } from '../mensaQuery';
import type { SearchSource } from '../types';

const price = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(locale(), {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

/** Dishes from the cached menu of the chosen canteen; see mensaQuery.ts for the query syntax. */
export const mensaSource: SearchSource<MensaDay[] | undefined> = {
  id: 'mensa',
  get enterLabel() {
    return t('enter.open');
  },
  hideWhenScoped: true,
  title: () => t('src.mensa', { canteen: MENSAS.find((m) => m.id === getMensaChoice())?.short ?? '' }),
  // The menu loads the first time the panel opens, not on every page load.
  useData(active) {
    const { result } = useMensa(active && isRemoteConfigured());
    return result.state === 'ready' ? result.menu.days : undefined;
  },
  search({ words, actions }, days) {
    if (words.length === 0 || !days) return [];
    const { hits, listing } = searchMensa(words, days);
    return hits.slice(0, listing ? 12 : 5).map(({ dish, date, key, score }) => ({
      key,
      score,
      icon: dish.diet.length > 0 ? DIET_EMOJI[dish.diet[0]] : <Icon name="mensa" size={15} />,
      title: dish.title,
      subtitle: `${dish.category} · ${dayLabel(date)}`,
      meta: dish.prices[0] !== null && <span className="finder__tag">{price(dish.prices[0])}</span>,
      onSelect: () => actions.openMensa(date),
    }));
  },
};
