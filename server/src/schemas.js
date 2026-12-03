import { z } from 'zod';

import { deviceSchema } from './auth.js';

export const LANGS = ['en', 'hi', 'or', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'es', 'fr', 'ar', 'zh'];
export const CATEGORIES = ['grocery', 'vegetables', 'fruits', 'fish', 'meat', 'dairy', 'tea', 'bakery', 'sweets', 'pharmacy', 'general'];
export const UNITS = ['kg', 'g', 'l', 'ml', 'pc', 'dozen', 'pack'];

const name = z.string().trim().min(1).max(80);
const mobile = z.string().regex(/^\d{10}$/);
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(6).max(128),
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

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
  device: deviceSchema,
});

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
  password: z.string().min(6).max(128),
  device: deviceSchema,
});

export const customerLoginSchema = z.object({ mobile, password: z.string().min(1).max(128), device: deviceSchema });

export const customerPatchSchema = z.object({ name: z.string().trim().min(1).max(80), email: optionalEmail });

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
});

export const orderStatusSchema = z.object({ status: z.enum(['accepted', 'rejected', 'ready', 'completed']) });
