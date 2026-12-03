import type { LangCode } from '@/i18n/languages';

// Shared primitive types. Server row types live in `src/lib/api/types.ts`.

export type LatLng = { latitude: number; longitude: number };

/** Units a shop owner can price a product in. */
export type Unit = 'kg' | 'g' | 'l' | 'ml' | 'pc' | 'dozen' | 'pack';

/** Names keyed by language code. At least one entry is always present. */
export type LocalizedName = Partial<Record<LangCode, string>>;

export type CategoryId =
  | 'grocery'
  | 'vegetables'
  | 'fruits'
  | 'fish'
  | 'meat'
  | 'dairy'
  | 'tea'
  | 'bakery'
  | 'sweets'
  | 'pharmacy'
  | 'general';
