import type { DietKey } from '../../shared/mensa';

export const DIET_LABELS: Record<DietKey, string> = {
  vegan: 'Vegan',
  vegetarian: 'Vegetarian',
  pork: 'Pork',
  beef: 'Beef',
  veal: 'Veal',
  poultry: 'Poultry',
  fish: 'Fish',
};

export const DIET_EMOJI: Record<DietKey, string> = {
  vegan: '🌱',
  vegetarian: '🥕',
  pork: '🐷',
  beef: '🐄',
  veal: '🐮',
  poultry: '🍗',
  fish: '🐟',
};

/** Display order: meat and fish first, then vegetarian, then vegan. */
export const DIET_ORDER: DietKey[] = ['beef', 'veal', 'pork', 'poultry', 'fish', 'vegetarian', 'vegan'];

interface Props {
  diet: DietKey;
  size?: number;
}

export default function DietIcon({ diet, size = 16 }: Props) {
  return (
    <span
      className="diet"
      style={{ fontSize: size * 0.9, width: size, height: size }}
      role="img"
      aria-label={DIET_LABELS[diet]}
      title={DIET_LABELS[diet]}
    >
      {DIET_EMOJI[diet]}
    </span>
  );
}
