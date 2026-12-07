import { File as DiskFile } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { api, ApiError } from './client';
import type { AdjustInput, CatalogRow, ProductInput, ProductRow, PurchaseInput, Report, ShopPatch, ShopRow, StockMove, StockRow } from './types';

// ---------------------------------------------------------------- shop

export async function fetchMyShop(): Promise<ShopRow | null> {
  try {
    return await api<ShopRow>('/me/shop');
  } catch (e) {
    if (e instanceof ApiError && e.code === 'shop_not_found') return null;
    throw e;
  }
}

export const updateShop = (patch: ShopPatch) => api<ShopRow>('/me/shop', { method: 'PATCH', body: patch });
export const cancelPayoutChange = () => api<ShopRow>('/me/shop/payout/cancel', { method: 'POST' });

// ---------------------------------------------------------------- products

export const listProducts = () => api<ProductRow[]>('/me/products');

export function saveProduct({ id, shop_id: _shop, ...fields }: ProductInput): Promise<ProductRow> {
  return id
    ? api<ProductRow>(`/me/products/${id}`, { method: 'PATCH', body: fields })
    : api<ProductRow>('/me/products', { method: 'POST', body: fields });
}

export const setProductStock = (id: string, inStock: boolean) =>
  api<ProductRow>(`/me/products/${id}`, { method: 'PATCH', body: { in_stock: inStock } });

export const deleteProduct = (id: string) => api<void>(`/me/products/${id}`, { method: 'DELETE' });

// ---------------------------------------------------------------- images

/**
 * Resizes a local photo to 1080 px wide, compresses it to JPEG and uploads it.
 * Returns the stored path (saved on the product/shop) and its URL.
 */
export async function uploadImage(localUri: string, kind: 'product' | 'shop' | 'owner' = 'product'): Promise<{ url: string; path: string }> {
  return api<{ url: string; path: string }>(`/me/uploads?kind=${kind}`, { method: 'POST', form: await photoForm(localUri), timeoutMs: 60_000 });
}

/** Customer's own profile photo. */
export async function uploadCustomerPhoto(localUri: string): Promise<{ url: string; path: string }> {
  return api<{ url: string; path: string }>('/customer/uploads', { method: 'POST', form: await photoForm(localUri), auth: 'customer', timeoutMs: 60_000 });
}

/** Shrinks the photo to 1080 px JPEG and wraps it for upload. */
async function photoForm(localUri: string) {
  const rendered = await ImageManipulator.manipulate(localUri, { maxWidth: 2160, maxHeight: 2160 }).resize({ width: 1080 }).renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.78 });

  const form = new FormData();
  if (Platform.OS === 'web') {
    form.append('file', await (await fetch(saved.uri)).blob(), 'photo.jpg');
  } else {
    // Expo's fetch (SDK 58) can't send React Native's { uri } file parts — it throws before
    // anything is sent. Read the small resized JPEG and attach its bytes instead.
    const bytes = await new DiskFile(saved.uri).bytes();
    form.append('file', { name: 'photo.jpg', type: 'image/jpeg', bytes: async () => bytes } as unknown as Blob);
  }
  return form;
}

// ---------------------------------------------------------------- catalogue

export const fetchCatalog = () => api<CatalogRow[]>('/catalog', { auth: false });

// ---------------------------------------------------------------- web photo search

export type WebPhoto = { id: string; title: string; thumb_url: string; credit: string };

/** Free-licensed photos from the web (Openverse) for a product name. */
export const searchWebPhotos = (q: string) => api<WebPhoto[]>(`/me/photo-search?q=${encodeURIComponent(q)}`, { timeoutMs: 25_000 });

/** Saves a chosen web photo into this shop's photos (stored in the database). */
export const saveWebPhoto = (id: string, kind: 'product' | 'shop' = 'product') =>
  api<{ path: string; url: string; credit: string }>('/me/uploads/from-search', { method: 'POST', body: { id, kind }, timeoutMs: 40_000 });

// ------------------------------------------------------------------ stock, profit, files

export const fetchStock = () => api<StockRow[]>('/me/stock');
export const fetchStockMoves = (productId?: string) => api<StockMove[]>(`/me/stock/moves${productId ? `?product_id=${productId}` : ''}`);
export const recordPurchase = (b: PurchaseInput) => api<StockRow>('/me/stock/purchase', { method: 'POST', body: b });
export const adjustStock = (b: AdjustInput) => api<StockRow>('/me/stock/adjust', { method: 'POST', body: b });
export const stopCountingStock = (id: string) => api<StockRow>(`/me/stock/${id}/stop`, { method: 'POST' });
export const setLowStockAt = (id: string, low_stock_at: number | null) => api<StockRow>(`/me/stock/${id}`, { method: 'PATCH', body: { low_stock_at } });
export const fetchReport = (from: string, to: string) => api<Report>(`/me/reports/summary?from=${from}&to=${to}`);
export const reportLink = (from: string, to: string, format: 'pdf' | 'csv') =>
  api<{ url: string }>('/me/reports/link', { method: 'POST', body: { from, to, format } });
export const ownerBillLink = (orderId: string) => api<{ url: string }>(`/me/orders/${orderId}/bill-link`, { method: 'POST' });
