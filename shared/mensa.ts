/** Wire format of GET /api/mensa (worker/mensa.ts -> src/components/MensaView.tsx). */

export type DietKey = 'vegan' | 'vegetarian' | 'pork' | 'beef' | 'veal' | 'poultry' | 'fish';

/** Feed `icons` codes. The feed has no legend; these follow the observed dishes. */
export const DIET_CODES: Record<string, DietKey> = {
  '24': 'vegan',
  '51': 'vegetarian',
  '45': 'pork',
  '46': 'beef',
  '47': 'veal',
  '49': 'poultry',
  '50': 'fish',
};

export interface MensaDish {
  /** Serving line, e.g. "Seezeit-Teller". Not unique within a day. */
  category: string;
  /** Side dishes (Sättigung, Gemüse, Salat, Dessert) vs. main dishes. */
  side: boolean;
  /** Clean display name; codes removed, entities decoded. */
  title: string;
  diet: DietKey[];
  /** Additive/allergen codes from the title and `kennzeichnungen` (unofficial). */
  codes: string[];
  /** Euro cents for students, staff, guests; null when the feed leaves it empty. */
  prices: [number | null, number | null, number | null];
}

export interface MensaDay {
  /** yyyy-mm-dd in Europe/Berlin. */
  date: string;
  dishes: MensaDish[];
}

export interface MensaMenu {
  days: MensaDay[];
  /** Epoch ms of the last successful fetch of the Seezeit feed. */
  fetchedAt: number;
  /** True when the feed could not be refreshed and this is the last good copy. */
  stale: boolean;
}
