import type { DietKey } from '../../shared/mensa';
import { t } from '../i18n';

// Labels, emoji and order of the diet keys (the Mensa view shows labels; the sidebar and search rows use the emoji).

export const DIET_LABELS: Record<DietKey, string> = {
  get vegan() {
    return t('diet.vegan');
  },
  get vegetarian() {
    return t('diet.vegetarian');
  },
  get pork() {
    return t('diet.pork');
  },
  get beef() {
    return t('diet.beef');
  },
  get veal() {
    return t('diet.veal');
  },
  get game() {
    return t('diet.game');
  },
  get poultry() {
    return t('diet.poultry');
  },
  get fish() {
    return t('diet.fish');
  },
};

export const DIET_EMOJI: Record<DietKey, string> = {
  vegan: '🌱',
  vegetarian: '🥕',
  pork: '🐷',
  beef: '🐄',
  veal: '🐮',
  game: '🦌',
  poultry: '🍗',
  fish: '🐟',
};

/** Display order: meat and fish first, then vegetarian, then vegan. */
export const DIET_ORDER: DietKey[] = ['beef', 'veal', 'game', 'pork', 'poultry', 'fish', 'vegetarian', 'vegan'];
