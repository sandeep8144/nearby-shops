import type { Offer } from '../offers';
import type { LangCode } from '@/i18n/languages';
import type { CategoryId, LocalizedName, Unit } from '@/lib/types';

/** API rows (snake_case, as stored in PostgreSQL). */
export type ShopRow = {
  id: string;
  owner_id: string;
  name: string;
  category: CategoryId;
  owner_name: string;
  mobile: string;
  address: string;
  latitude: number;
  longitude: number;
  is_open: boolean;
  photo_path: string | null;
  /** Full URL computed by the API from photo_path. */
  photo_url: string | null;
  /** The shop owner's own photo (shown to customers next to the shop photo). */
  owner_photo_path?: string | null;
  owner_photo_url?: string | null;
  created_at: string;
  updated_at: string;
};

export type ProductRow = {
  id: string;
  shop_id: string;
  names: LocalizedName;
  primary_lang: LangCode;
  catalog_key: string | null;
  price: number;
  unit_qty: number;
  unit: Unit;
  expiry: string | null;
  in_stock: boolean;
  image_path: string | null;
  /** Full URL computed by the API from image_path. */
  image_url: string | null;
  /** Offer set by the shop owner (see lib/offers.ts). */
  offer?: Offer | null;
  created_at: string;
  updated_at: string;
};

export type CatalogRow = {
  key: string;
  category: CategoryId;
  names: LocalizedName;
  aliases: string[];
  unit: Unit;
  unit_qty: number;
  default_price: number;
  shelf_days: number | null;
  image_path: string | null;
  image_url: string | null;
  image_credit: string | null;
};

export type ShopPatch = Partial<Pick<ShopRow, 'name' | 'category' | 'mobile' | 'address' | 'latitude' | 'longitude' | 'is_open' | 'photo_path' | 'owner_photo_path' | 'owner_name'>>;

export type ProductInput = {
  id?: string;
  shop_id: string;
  names: LocalizedName;
  primary_lang: LangCode;
  catalog_key: string | null;
  price: number;
  unit_qty: number;
  unit: Unit;
  expiry: string | null;
  in_stock: boolean;
  /** uploads/<owner>/<file>.jpg from uploadImage, or catalog/<key>.jpg */
  image_path: string | null;
  offer?: Offer | null;
};

/** Shop details sent at registration; the API creates the shop in the same transaction. */
export type NewShopMeta = {
  name: string;
  category: CategoryId;
  owner_name: string;
  mobile: string;
  address: string;
  latitude: number;
  longitude: number;
};

/** A product that matched the customer's search inside a nearby shop. */
export type MatchedProduct = Pick<ProductRow, 'id' | 'names' | 'primary_lang' | 'catalog_key' | 'price' | 'unit_qty' | 'unit' | 'image_path' | 'image_url' | 'offer'>;

/** Public shop info as customers see it. */
export type PublicShop = Pick<
  ShopRow,
  'id' | 'name' | 'category' | 'address' | 'mobile' | 'latitude' | 'longitude' | 'is_open' | 'photo_path' | 'photo_url' | 'updated_at'
> & Partial<Pick<ShopRow, 'owner_name' | 'owner_photo_url'>> & { product_count: number; rating_avg: number | null; rating_count: number };

export type NearbyShop = PublicShop & {
  distance_m: number;
  matches: MatchedProduct[];
  /** Products with a running offer (newer servers). */
  offer_count?: number;
  /** Up to 4 products with a running offer, for the deals banner (newer servers). */
  offer_items?: MatchedProduct[];
};

export type OrderStatus = 'pending' | 'accepted' | 'ready' | 'completed' | 'rejected' | 'cancelled';

export type OrderItem = {
  product_id: string;
  names: LocalizedName;
  primary_lang: LangCode;
  catalog_key: string | null;
  image_path: string | null;
  image_url: string | null;
  unit: Unit;
  price: number;
  unit_qty: number;
  /** Quantity in base units (g, ml or pieces). */
  base_qty: number;
  line_total: number;
  /** Discount from the offer (orders placed after offers were added). */
  saved?: number;
  offer?: Offer | null;
};

export type OrderRow = {
  id: string;
  code: string;
  shop_id: string;
  customer_id: string;
  customer_name: string;
  customer_mobile: string;
  items: OrderItem[];
  total: number;
  note: string | null;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
  accepted_at: string | null;
  ready_at: string | null;
  completed_at: string | null;
  closed_at: string | null;
  /** The rating this viewer gave for this order (customer → shop, or shop → customer). */
  my_rating?: Rating | null;
  // Owner view
  their_rating?: Rating | null;
  customer_rating_avg?: number | null;
  customer_rating_count?: number;
  customer_photo_url?: string | null;
  // Customer view
  shop_name?: string;
  shop_latitude?: number;
  shop_longitude?: number;
  shop_mobile?: string;
  shop_photo_url?: string | null;
  shop_category?: CategoryId;
};

export type Rating = { stars: number; comment: string | null };

export type Review = { stars: number; comment: string | null; created_at: string; customer_name: string };
