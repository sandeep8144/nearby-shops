import type { LangCode } from '@/i18n/languages';

// Shared primitive types. Server row types live in `src/lib/api/types.ts`.

export type LatLng = { latitude: number; longitude: number };

/** Units a shop owner can price a product in. */
export type Unit = 'kg' | 'g' | 'l' | 'ml' | 'pc' | 'dozen' | 'pack';

/** Names keyed by language code. At least one entry is always present. */
export type LocalizedName = Partial<Record<LangCode, string>>;

/** Built-in key (see lib/categories.ts), an admin-added one like 'tailor', or 'other'. */
export type CategoryId = string;
