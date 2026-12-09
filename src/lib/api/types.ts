import type { Offer } from '../offers';
import type { LangCode } from '@/i18n/languages';
import type { CategoryId, LocalizedName, Unit } from '@/lib/types';

export type OpeningRange = { from: string; to: string };
export type ExpressOption = {
  /** Ready at the latest this many minutes after the order. */
  minutes: number;
  /** Set for a window like "1–2 days" (from_minutes … minutes). */
  from_minutes?: number | null;
  fee_type: 'amount' | 'percent';
  fee: number;
};

export type CashFee = { fee_type: 'amount' | 'percent'; fee: number };

/** API rows (snake_case, as stored in PostgreSQL). */
export type ShopRow = {
  id: string;
  owner_id: string;
  name: string;
  category: CategoryId;
  /** What the owner typed when the category is "other" (waiting for the admin). */
  category_request?: string | null;
  owner_name: string;
  mobile: string;
  address: string;
  latitude: number;
  longitude: number;
  is_open: boolean;
  /** Opening times every day, India time, e.g. [{from:'06:00',to:'14:00'}]. */
  hours?: OpeningRange[] | null;
  /** Open and close by itself at those times. */
  hours_auto?: boolean;
  /** Urgent service options customers can pick. */
  express?: ExpressOption[] | null;
  /** Extra charge when a pickup order is paid at the shop. */
  cash_fee?: CashFee | null;
  photo_path: string | null;
  /** Full URL computed by the API from photo_path. */
  photo_url: string | null;
  /** The shop owner's own photo (shown to customers next to the shop photo). */
  owner_photo_path?: string | null;
  owner_photo_url?: string | null;
  /** Home delivery: fee = max(min fee, per-km × distance), only within max km. */
  delivery_enabled?: boolean;
  delivery_per_km?: number;
  delivery_min_fee?: number;
  delivery_max_km?: number;
  /** UPI ID customers pay into (owner view only). */
  upi_id?: string | null;
  upi_name?: string | null;
  /** 'upi' = pay into upi_id; 'bank' = pay into the bank account (as account@IFSC.ifsc.npci). */
  payout_method?: 'upi' | 'bank';
  /** The bank account number is stored encrypted; the owner only sees the last 4 digits. */
  bank_account_masked?: string | null;
  has_bank_account?: boolean;
  bank_ifsc?: string | null;
  bank_holder?: string | null;
  /** Changing payout details needs this PIN; the first save creates it. */
  payout_pin_set?: boolean;
  /** A change waiting 24 hours before customers are sent there. */
  payout_pending?: { payout_method: 'upi' | 'bank'; upi_id: string | null; bank_account_masked: string | null; bank_ifsc: string | null; effective_at: string } | null;
  payout_events?: { kind: string; created_at: string }[];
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
  /** Minutes the shop needs to make it ready (e.g. 2880 = 2 days). */
  ready_in_min?: number | null;
  /** Stock left in base units (g / ml / pc / dozen / pack). null = the shop doesn't count it. */
  stock_qty?: number | null;
  /** Owner only: average buying cost of one base unit. */
  avg_cost?: number | null;
  /** Owner only: warn when stock falls to this many base units. */
  low_stock_at?: number | null;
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

export type ShopPatch = Partial<Pick<ShopRow, 'name' | 'category' | 'category_request' | 'hours' | 'hours_auto' | 'express' | 'cash_fee' | 'mobile' | 'address' | 'latitude' | 'longitude' | 'is_open' | 'photo_path' | 'owner_photo_path' | 'owner_name' | 'delivery_enabled' | 'delivery_per_km' | 'delivery_min_fee' | 'delivery_max_km' | 'upi_id' | 'upi_name' | 'payout_method' | 'bank_ifsc' | 'bank_holder'>> & {
  /** New bank account number (sent once, saved encrypted). */
  bank_account?: string | null;
  payout_pin?: string;
  new_payout_pin?: string;
};

/** Where the customer pays for an order (decrypted by the server for that order only). */
export type PayInfo =
  | { available: false }
  | { available: true; kind: 'upi' | 'bank'; pa: string; pn: string; amount: number; note: string; label: string };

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
  /** Minutes the shop needs to make it ready (e.g. 2880 = 2 days). */
  ready_in_min?: number | null;
};

/** Shop details sent at registration; the API creates the shop in the same transaction. */
export type NewShopMeta = {
  name: string;
  category: CategoryId;
  category_request?: string;
  owner_name: string;
  mobile: string;
  address: string;
  latitude: number;
  longitude: number;
};

/** A product that matched the customer's search inside a nearby shop. */
export type MatchedProduct = Pick<ProductRow, 'id' | 'names' | 'primary_lang' | 'catalog_key' | 'price' | 'unit_qty' | 'unit' | 'image_path' | 'image_url' | 'offer' | 'ready_in_min'>;

/** Public shop info as customers see it. */
export type PublicShop = Pick<
  ShopRow,
  'id' | 'name' | 'category' | 'address' | 'mobile' | 'latitude' | 'longitude' | 'is_open' | 'photo_path' | 'photo_url' | 'updated_at'
> &
  Partial<Pick<ShopRow, 'owner_name' | 'owner_photo_url' | 'delivery_enabled' | 'delivery_per_km' | 'delivery_min_fee' | 'delivery_max_km' | 'category_request' | 'hours' | 'hours_auto' | 'express' | 'cash_fee'>> & {
    product_count: number;
    rating_avg: number | null;
    rating_count: number;
    /** The shop has a UPI ID, so customers can pay online with PhonePe / Google Pay. */
    accepts_upi?: boolean;
  };

export type NearbyShop = PublicShop & {
  distance_m: number;
  matches: MatchedProduct[];
  /** Products with a running offer (newer servers). */
  offer_count?: number;
  /** Up to 4 products with a running offer, for the deals banner (newer servers). */
  offer_items?: MatchedProduct[];
};

export type Fulfilment = 'pickup' | 'delivery';

export type LivePoint = { latitude: number; longitude: number; accuracy: number | null; updated_at: string };
export type TrackInfo = {
  order_id: string;
  status: OrderStatus;
  fulfilment: Fulfilment;
  customer_sharing: boolean;
  shop: { name: string; latitude: number; longitude: number; mobile: string };
  destination: { address: string; latitude: number; longitude: number } | null;
  /** The customer walking to the shop (pickup, when they share). */
  customer: LivePoint | null;
  /** The shop's phone on the way (delivery). */
  rider: LivePoint | null;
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
  // Delivery and payment (newer servers)
  fulfilment?: Fulfilment;
  items_total?: number;
  delivery_fee?: number;
  /** Pickup: when the customer said they will come. */
  pickup_at?: string | null;
  /** When the shop promised it ready (slowest item's "ready in", or the urgent option). */
  ready_by?: string | null;
  express?: ExpressOption | null;
  express_fee?: number | string;
  cash_fee?: number | string;
  delivery_km?: number | null;
  delivery_address?: string | null;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  payment_method?: 'cash' | 'online' | 'upi' | 'card';
  payment_status?: 'unpaid' | 'claimed' | 'paid';
  payment_ref?: string | null;
  customer_sharing?: boolean;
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

// ------------------------------------------------------------------ stock & profit

export type StockRow = ProductRow & { stock_qty: number | null; avg_cost: number | null; low_stock_at: number | null; sold_7d: number; last_purchase_at: string | null };

export type StockMoveKind = 'purchase' | 'sale' | 'counter_sale' | 'waste' | 'correction' | 'return';
export type StockMove = {
  id: number;
  product_id: string | null;
  product_name: string;
  kind: StockMoveKind;
  qty: number;
  unit_cost: number | null;
  amount: number | null;
  packs: number | null;
  pack_name: string | null;
  pack_size: number | null;
  supplier: string | null;
  note: string | null;
  order_id: string | null;
  order_code: string | null;
  created_at: string;
};

export type PurchaseInput = {
  product_id: string;
  packs: number;
  /** Base units in one pack, e.g. 30 (eggs in a tray) or 25000 (g in a 25 kg bag). */
  pack_size: number;
  pack_name?: string | null;
  total_cost: number;
  /** Base units that arrived broken / spoiled (counted as waste). */
  damaged?: number | null;
  supplier?: string | null;
  note?: string | null;
  date?: string | null;
};

export type AdjustInput = {
  product_id: string;
  kind: 'counter_sale' | 'waste' | 'correction';
  qty: number;
  amount?: number | null;
  note?: string | null;
};

export type ReportDay = { date: string; orders: number; sales: number; cost: number; profit: number; purchases: number };
export type ReportProduct = {
  product_id: string | null;
  name: string;
  sold_qty: number;
  sales: number;
  cost: number;
  waste: number;
  profit: number;
  known_cost: boolean;
  bought_qty: number;
  bought: number;
};
export type Report = {
  from: string;
  to: string;
  orders: number;
  sales: number;
  order_sales: number;
  counter_sales: number;
  delivery_fees: number;
  cost: number;
  waste: number;
  profit: number;
  unknown_cost_sales: number;
  purchases: number;
  cash: number;
  online: number;
  days: ReportDay[];
  products: ReportProduct[];
};
