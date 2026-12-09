import { z } from 'zod';

import { deviceSchema } from './auth.js';
import { offerSchema } from './offers.js';

export const LANGS = ['en', 'hi', 'or', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'es', 'fr', 'ar', 'zh'];
export const CATEGORIES = ['grocery', 'vegetables', 'fruits', 'fish', 'meat', 'dairy', 'tea', 'bakery', 'sweets', 'pharmacy', 'general'];
export const UNITS = ['kg', 'g', 'l', 'ml', 'pc', 'dozen', 'pack'];

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const hoursSchema = z.array(z.object({ from: hhmm, to: hhmm }).strict().refine((r) => r.from !== r.to, { message: 'empty_range' })).max(6).nullable();
export const expressSchema = z
  .array(
    z
      .object({
        minutes: z.number().int().min(10).max(60 * 24 * 14),
        /** A window like "1–2 days": from_minutes … minutes. */
        from_minutes: z.number().int().min(10).max(60 * 24 * 14).nullable().optional(),
        fee_type: z.enum(['amount', 'percent']),
        fee: z.number().min(0).max(100_000),
      })
      .strict()
      .refine((o) => o.fee_type !== 'percent' || o.fee <= 200, { message: 'fee_too_high' })
      .refine((o) => !o.from_minutes || o.from_minutes < o.minutes, { message: 'bad_window' }),
  )
  .max(5)
  .refine((a) => new Set(a.map((o) => o.minutes)).size === a.length, { message: 'same_urgent_time' })
  .nullable();
/** Built-in key, an admin-added one, or 'other' (checked against the database in the route). */
export const categoryField = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{1,30}$/);


const name = z.string().trim().min(1).max(80);
const mobile = z.string().regex(/^\d{10}$/);
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

const email = z.string().trim().toLowerCase().email().max(254);

// Accounts are opened with email + mobile; a password is optional (older app versions send one).
/** 4-digit login PIN. */
export const pin = z.string().regex(/^\d{4}$/);

export const registerSchema = z.object({
  email,
  pin: pin.optional(),
  password: z.string().min(6).max(128).optional(),
  device: deviceSchema,
  shop: z.object({
    name: z.string().trim().min(2).max(80),
    category: categoryField,
    /** What kind of shop it is, when the category is "other". */
    category_request: z.string().trim().max(60).optional(),
    owner_name: name,
    mobile,
    address: z.string().trim().max(300),
    latitude: lat,
    longitude: lng,
  }),
});

/** Shop sign-in: the email OR the shop's mobile number (no password), or email + password for older accounts. */
export const loginSchema = z
  .object({ email: email.optional(), mobile: mobile.optional(), password: z.string().min(1).max(128).optional(), pin: pin.optional(), device: deviceSchema })
  .refine((v) => v.email || v.mobile, { message: 'email or mobile required' })
  .refine((v) => !v.password || v.email, { message: 'email required with password' });

export const shopPatchSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    category: categoryField,
    category_request: z.string().trim().max(60).nullable(),
    owner_name: name,
    mobile,
    address: z.string().trim().max(300),
    latitude: lat,
    longitude: lng,
    is_open: z.boolean(),
    hours: hoursSchema,
    hours_auto: z.boolean(),
    express: expressSchema,
    /** Extra charge when a pickup order is paid at the shop. */
    cash_fee: z
      .object({ fee_type: z.enum(['amount', 'percent']), fee: z.number().min(0).max(10_000) })
      .strict()
      .refine((o) => o.fee_type !== 'percent' || o.fee <= 50, { message: 'fee_too_high' })
      .nullable(),
    photo_path: z.string().max(300).nullable(),
    owner_photo_path: z.string().max(300).nullable(),
    delivery_enabled: z.boolean(),
    delivery_per_km: z.number().min(0).max(500),
    delivery_min_fee: z.number().min(0).max(1000),
    delivery_max_km: z.number().min(0.5).max(50),
    upi_id: z
      .string()
      .trim()
      .max(100)
      .regex(/^[\w.-]{2,}@[A-Za-z][\w.-]{1,}$/, 'invalid_upi')
      .nullable()
      .or(z.literal('').transform(() => null)),
    upi_name: z.string().trim().max(80).nullable(),
    payout_method: z.enum(['upi', 'bank']),
    bank_account: z
      .string()
      .trim()
      .regex(/^\d{9,18}$/, 'invalid_account')
      .nullable()
      .or(z.literal('').transform(() => null)),
    bank_ifsc: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'invalid_ifsc')
      .nullable()
      .or(z.literal('').transform(() => null)),
    bank_holder: z.string().trim().max(80).nullable(),
    /** Needed to change payout details (created on the first save). */
    payout_pin: z.string().regex(/^\d{4,6}$/),
    new_payout_pin: z.string().regex(/^\d{4,6}$/),
  })
  .partial()
  .strict();

const names = z
  .partialRecord(z.enum(LANGS), z.string().trim().max(120))
  .transform((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v)))
  .refine((r) => Object.keys(r).length > 0, 'At least one name is required');

export const productSchema = z
  .object({
    names,
    primary_lang: z.enum(LANGS),
    catalog_key: z.string().max(40).nullable(),
    price: z.number().positive().max(10_000_000),
    unit_qty: z.number().positive().max(100_000),
    unit: z.enum(UNITS),
    expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    in_stock: z.boolean(),
    image_path: z.string().max(300).nullable(),
    offer: offerSchema.optional(),
    /** How long the shop needs to make it ready, e.g. 2880 = 2 days (tailoring). */
    ready_in_min: z.number().int().min(0).max(60 * 24 * 60).nullable().optional(),
  })
  .strict();

export const nearbySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().int().min(50).max(20_000).default(1000),
  q: z.string().trim().toLowerCase().max(60).optional().transform((v) => v || null),
  // Categories whose names (in any language) match the search, worked out by the app.
  cats: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').filter((c) => /^[a-z][a-z0-9_]{1,30}$/.test(c)).slice(0, 30) : [])),
});

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .optional()
  .nullable()
  .transform((v) => v || null)
  .refine((v) => v === null || /^\S+@\S+\.\S+$/.test(v), 'Invalid email');

export const customerRegisterSchema = z.object({
  name: z.string().trim().min(1).max(80),
  mobile,
  email: optionalEmail,
  password: z.string().min(6).max(128).optional(),
  pin: pin.optional(),
  device: deviceSchema,
});

/** Customer sign-in: the mobile number OR the email (no password), or mobile + password for older accounts. */
export const customerLoginSchema = z
  .object({ mobile: mobile.optional(), email: email.optional(), password: z.string().min(1).max(128).optional(), pin: pin.optional(), device: deviceSchema })
  .refine((v) => v.email || v.mobile, { message: 'mobile or email required' })
  .refine((v) => !v.password || v.mobile, { message: 'mobile required with password' });

export const customerPatchSchema = z.object({ name: z.string().trim().min(1).max(80), email: optionalEmail });
export const customerPhotoSchema = z.object({ photo_path: z.string().max(300).nullable() });

export const ratingSchema = z.object({
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
});

export const orderCreateSchema = z.object({
  shop_id: z.uuid(),
  items: z
    .array(z.object({ product_id: z.uuid(), base_qty: z.number().positive().max(1_000_000) }))
    .min(1)
    .max(50),
  note: z.string().trim().max(300).optional().transform((v) => v || null),
  fulfilment: z.enum(['pickup', 'delivery']).default('pickup'),
  /** cash = pay at the shop; online = UPI or card right after placing. Delivery is always online. */
  payment: z.enum(['cash', 'online']).default('cash'),
  delivery: z.object({ address: z.string().trim().min(3).max(300), latitude: lat, longitude: lng }).optional(),
  share_location: z.boolean().default(false),
  /** Pickup: when the customer will come (ISO time). */
  pickup_at: z.iso.datetime({ offset: true }).optional(),
  /** Urgent service: minutes of the shop's option the customer picked. */
  express_minutes: z.number().int().positive().optional(),
});

export const orderPaySchema = z.object({ method: z.enum(['upi', 'card']), ref: z.string().trim().max(60).optional() });
export const locationSchema = z.object({ latitude: lat, longitude: lng, accuracy: z.number().min(0).max(100000).optional() });
export const shareSchema = z.object({ sharing: z.boolean() });

export const orderStatusSchema = z.object({ status: z.enum(['accepted', 'rejected', 'ready', 'completed']) });

/** Set the login PIN the first time (current_pin not needed) or change it (current_pin required). */
export const pinChangeSchema = z.object({ pin, current_pin: pin.optional() });

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const qty = z.coerce.number().positive().max(10_000_000);

/** Stock bought: packs × pack_size base units (e.g. 2 trays × 30 pc) for total_cost rupees. */
export const purchaseSchema = z.object({
  product_id: z.uuid(),
  packs: qty,
  pack_size: qty,
  pack_name: z.string().trim().max(30).optional().nullable(),
  total_cost: z.coerce.number().min(0).max(10_000_000),
  /** Base units that arrived broken / spoiled: taken off again and counted as waste. */
  damaged: z.coerce.number().min(0).max(10_000_000).optional().nullable(),
  supplier: z.string().trim().max(80).optional().nullable(),
  note: z.string().trim().max(200).optional().nullable(),
  date: dateStr.optional().nullable(),
});

export const adjustSchema = z.object({
  product_id: z.uuid(),
  kind: z.enum(['counter_sale', 'waste', 'correction']),
  qty: z.coerce.number().min(0).max(10_000_000), // correction: the exact count now on the shelf
  amount: z.coerce.number().min(0).max(10_000_000).optional().nullable(),
  note: z.string().trim().max(200).optional().nullable(),
});

export const lowStockSchema = z.object({ low_stock_at: z.coerce.number().min(0).max(10_000_000).nullable() });

export const reportRangeSchema = z
  .object({ from: dateStr.optional(), to: dateStr.optional() })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { message: 'from after to' })
  .refine((v) => !v.from || !v.to || (Date.parse(v.to) - Date.parse(v.from)) / 864e5 <= 366, { message: 'range too long' });

export const reportLinkSchema = z.object({ from: dateStr.optional(), to: dateStr.optional(), format: z.enum(['pdf', 'csv']).default('pdf') });
