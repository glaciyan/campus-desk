import type { DietKey } from '../../shared/mensa';

// Labels, emoji and order of the diet keys (the Mensa view shows labels; the sidebar and search rows use the emoji).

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
