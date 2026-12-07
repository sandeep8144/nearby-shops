import { z } from 'zod';

import { deviceSchema } from './auth.js';
import { offerSchema } from './offers.js';

export const LANGS = ['en', 'hi', 'or', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'es', 'fr', 'ar', 'zh'];
export const CATEGORIES = ['grocery', 'vegetables', 'fruits', 'fish', 'meat', 'dairy', 'tea', 'bakery', 'sweets', 'pharmacy', 'general'];
export const UNITS = ['kg', 'g', 'l', 'ml', 'pc', 'dozen', 'pack'];

const name = z.string().trim().min(1).max(80);
const mobile = z.string().regex(/^\d{10}$/);
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

const email = z.string().trim().toLowerCase().email().max(254);

// Accounts are opened with email + mobile; a password is optional (older app versions send one).
export const registerSchema = z.object({
  email,
  password: z.string().min(6).max(128).optional(),
  device: deviceSchema,
  shop: z.object({
    name: z.string().trim().min(2).max(80),
    category: z.enum(CATEGORIES),
    owner_name: name,
    mobile,
    address: z.string().trim().max(300),
    latitude: lat,
    longitude: lng,
  }),
});

/** Shop sign-in: the email OR the shop's mobile number (no password), or email + password for older accounts. */
export const loginSchema = z
  .object({ email: email.optional(), mobile: mobile.optional(), password: z.string().min(1).max(128).optional(), device: deviceSchema })
  .refine((v) => v.email || v.mobile, { message: 'email or mobile required' })
  .refine((v) => !v.password || v.email, { message: 'email required with password' });

export const shopPatchSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    category: z.enum(CATEGORIES),
    owner_name: name,
    mobile,
    address: z.string().trim().max(300),
    latitude: lat,
    longitude: lng,
    is_open: z.boolean(),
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
    .transform((v) => (v ? v.split(',').filter((c) => CATEGORIES.includes(c)) : [])),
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
  device: deviceSchema,
});

/** Customer sign-in: the mobile number OR the email (no password), or mobile + password for older accounts. */
export const customerLoginSchema = z
  .object({ mobile: mobile.optional(), email: email.optional(), password: z.string().min(1).max(128).optional(), device: deviceSchema })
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
});

export const orderPaySchema = z.object({ method: z.enum(['upi', 'card']), ref: z.string().trim().max(60).optional() });
export const locationSchema = z.object({ latitude: lat, longitude: lng, accuracy: z.number().min(0).max(100000).optional() });
export const shareSchema = z.object({ sharing: z.boolean() });

export const orderStatusSchema = z.object({ status: z.enum(['accepted', 'rejected', 'ready', 'completed']) });
