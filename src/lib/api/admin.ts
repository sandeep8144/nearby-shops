import { api } from './client';
import type { OrderRow, OrderStatus, ProductRow, ShopRow } from './types';

const A = { auth: 'admin' as const };

export type AdminOverview = {
  counts: {
    shops: number;
    open_shops: number;
    customers: number;
    products: number;
    orders: number;
    orders_today: number;
    orders_active: number;
    revenue: number;
    revenue_today: number;
    avg_shop_rating: number | null;
    ratings: number;
    active_devices: number;
  };
  daily: { day: string; orders: number; revenue: number }[];
  recent: { id: string; code: string; status: OrderStatus; total: number; created_at: string; customer_name: string; shop_name: string }[];
  top_shops: { id: string; name: string; category: ShopRow['category']; orders: number; revenue: number }[];
};

export type AdminShop = ShopRow & {
  owner_email: string;
  is_blocked: boolean;
  product_count: number;
  order_count: number;
  revenue: number;
  rating_avg: number | null;
  rating_count: number;
  payout_pin_set?: boolean;
  payout_change_waiting?: boolean;
  has_login_pin?: boolean;
};

export type AdminCustomer = {
  id: string;
  name: string;
  mobile: string;
  email: string | null;
  is_blocked: boolean;
  has_login_pin?: boolean;
  registered: boolean;
  created_at: string;
  order_count: number;
  spent: number;
  rating_avg: number | null;
  last_seen_at: string | null;
};

export type AdminRating = {
  id: string;
  order_id: string;
  direction: 'customer_to_shop' | 'shop_to_customer';
  stars: number;
  comment: string | null;
  created_at: string;
  shop_name: string;
  customer_name: string;
};

export type AdminDevice = {
  id: string;
  role: 'owner' | 'customer' | 'admin';
  user_id: string;
  user_label: string | null;
  device_name: string | null;
  platform: string | null;
  os_version: string | null;
  app_version: string | null;
  ip: string | null;
  created_at: string;
  last_seen_at: string;
  revoked_at: string | null;
};

export type AdminCrash = {
  id: string;
  kind: 'js' | 'native' | 'render';
  message: string;
  stack: string | null;
  platform: string | null;
  device_name: string | null;
  os_version: string | null;
  app_version: string | null;
  ip: string | null;
  created_at: string;
};

/** owner = Super admin, admin = Admin, viewer = Teammate (view only). */
export type AdminRole = 'owner' | 'admin' | 'viewer';

export const ROLE_LABEL: Record<AdminRole, string> = { owner: 'Super admin', admin: 'Admin', viewer: 'Teammate' };
export type TeamMember = {
  id: string;
  email: string;
  name: string;
  /** 'pending' = registered, waiting for the super admin to give access. */
  role: AdminRole | 'pending';
  created_at: string;
  last_login_at: string | null;
  last_seen_at: string | null;
  invited_by_name: string | null;
  is_me: boolean;
  /** An unused invite / reset code. `code` is only shown to full admins. */
  pending: { kind: 'invite' | 'reset'; expires_at: string; code: string | null } | null;
};
export type IssuedCode = { code: string; expires_at: string };

export type AdminOrder = OrderRow & { shop_name: string };
export type AdminProduct = ProductRow & { shop_name: string };

const qs = (p: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : '';
};

export type AdminCategory = { key: string; names: Record<string, string>; icon: string; active: boolean; created_at: string; shop_count: number };
/** A shop registered under "Other", with what its owner typed. */
export type WaitingShop = { id: string; name: string; owner_name: string; mobile: string; address: string; category_request: string | null; created_at: string };
export type AdminCategories = { builtin: string[]; categories: AdminCategory[]; waiting: WaitingShop[] };

export const adminApi = {
  overview: () => api<AdminOverview>('/admin/overview', A),
  shops: (q?: string) => api<AdminShop[]>(`/admin/shops${qs({ q })}`, A),
  shop: (id: string) =>
    api<{ shop: AdminShop; products: ProductRow[]; orders: OrderRow[]; reviews: AdminRating[]; devices: AdminDevice[] }>(`/admin/shops/${id}`, A),
  customers: (q?: string) => api<AdminCustomer[]>(`/admin/customers${qs({ q })}`, A),
  customer: (id: string) =>
    api<{ customer: AdminCustomer; orders: AdminOrder[]; reviews: AdminRating[]; devices: AdminDevice[] }>(`/admin/customers/${id}`, A),
  orders: (q?: string, status?: OrderStatus) => api<AdminOrder[]>(`/admin/orders${qs({ q, status })}`, A),
  products: (q?: string) => api<AdminProduct[]>(`/admin/products${qs({ q })}`, A),
  ratings: () => api<AdminRating[]>('/admin/ratings', A),
  devices: () => api<AdminDevice[]>('/admin/devices', A),
  crashes: () => api<AdminCrash[]>('/admin/errors', A),
  resetPayoutPin: (shopId: string) => api(`/admin/shops/${shopId}/reset-payout-pin`, { ...A, method: 'POST' }),
  resetOwnerLoginPin: (shopId: string) => api(`/admin/shops/${shopId}/reset-login-pin`, { ...A, method: 'POST' }),
  resetCustomerLoginPin: (id: string) => api(`/admin/customers/${id}/reset-login-pin`, { ...A, method: 'POST' }),
  blockOwner: (id: string, is_blocked: boolean) => api(`/admin/owners/${id}`, { ...A, method: 'PATCH', body: { is_blocked } }),
  blockCustomer: (id: string, is_blocked: boolean) => api(`/admin/customers/${id}`, { ...A, method: 'PATCH', body: { is_blocked } }),
  revokeDevice: (id: string) => api(`/admin/sessions/${id}/revoke`, { ...A, method: 'POST' }),
  team: () => api<TeamMember[]>('/admin/team', A),
  categories: () => api<AdminCategories>('/admin/categories', A),
  addCategory: (body: { name: string; icon?: string; shop_ids?: string[] }) => api<AdminCategory>('/admin/categories', { ...A, method: 'POST', body }),
  updateCategory: (key: string, body: { active?: boolean; icon?: string; name?: string }) => api<AdminCategory>(`/admin/categories/${key}`, { ...A, method: 'PATCH', body }),
  moveShop: (shopId: string, category: string) => api(`/admin/shops/${shopId}/category`, { ...A, method: 'POST', body: { category } }),
  setRole: (id: string, role: AdminRole) => api(`/admin/team/${id}`, { ...A, method: 'PATCH', body: { role } }),
  newCode: (id: string) => api<IssuedCode>(`/admin/team/${id}/code`, { ...A, method: 'POST' }),
  removeMember: (id: string) => api(`/admin/team/${id}`, { ...A, method: 'DELETE' }),
  register: (body: { name: string; email: string; password: string }) => api<{ ok: true; pending: true }>('/admin/register', { method: 'POST', body, auth: false }),
  forgot: (email: string) => api<{ ok: true; minutes: number }>('/admin/forgot', { method: 'POST', body: { email: email.trim() }, auth: false }),
};
