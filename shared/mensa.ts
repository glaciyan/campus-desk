/** Wire format of GET /api/mensa?mensa=<id> (worker/mensa.ts -> src/components/MensaView.tsx). */

/** The canteens the app can show; each has its own Seezeit feed in worker/mensa.ts. */
export const MENSAS = [
  { id: 'htwg', label: 'HTWG Konstanz', short: 'HTWG' },
  { id: 'giessberg', label: 'Giessberg', short: 'Giessberg' },
] as const;

export type MensaId = (typeof MENSAS)[number]['id'];

export const isMensaId = (value: unknown): value is MensaId => MENSAS.some((m) => m.id === value);

export type DietKey = 'vegan' | 'vegetarian' | 'pork' | 'beef' | 'veal' | 'game' | 'poultry' | 'fish';

/** Feed `icons` codes. The feed has no legend; these follow the observed dishes. */
export const DIET_CODES: Record<string, DietKey> = {
  '24': 'vegan',
  '51': 'vegetarian',
  '45': 'pork',
  '46': 'beef',
  '47': 'veal',
  '49': 'poultry',
  '50': 'fish',
  '52': 'game',
};

/** Seezeit's allergen (25a-38) and additive (1-12) codes, from the legend on seezeit.com's menu pages; named by `mensa.code.*`. */
export const MENSA_CODES = [
  '25a', '25b', '25c', '25d', '25e', '25f', '26', '27', '28', '29',
  '30', '31', '32a', '32b', '32c', '32d', '32e', '32f', '32g', '32h',
  '32i', '33', '34', '35', '36', '37', '38', '1', '2', '3',
  '4', '5', '6', '7', '8', '9', '10', '11', '12',
] as const;

export const isMensaCode = (code: string): code is (typeof MENSA_CODES)[number] => (MENSA_CODES as readonly string[]).includes(code);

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
