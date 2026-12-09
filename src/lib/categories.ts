import { useQuery } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import type { LangCode } from '@/i18n/languages';
import { api } from './api/client';
import type { CategoryId, LocalizedName } from './types';

/**
 * Shop categories. The built-in ones (grocery, fish, …) are in the app with their own icons,
 * photos and translations. The admin can add more (e.g. Tailor); those come from the server.
 * "other" is a shop whose owner typed their own kind of shop, waiting for the admin.
 */
export const BUILTIN = ['grocery', 'vegetables', 'fruits', 'fish', 'meat', 'dairy', 'tea', 'bakery', 'sweets', 'pharmacy', 'general'] as const;
export type BuiltinCategory = (typeof BUILTIN)[number];
export const OTHER = 'other';
export const isBuiltin = (id: string): id is BuiltinCategory => (BUILTIN as readonly string[]).includes(id);

export type ExtraCategory = { key: string; names: LocalizedName; icon: string };

let extras: ExtraCategory[] = [];
const subs = new Set<() => void>();
function setExtras(list: ExtraCategory[]) {
  if (JSON.stringify(list) === JSON.stringify(extras)) return;
  extras = list;
  subs.forEach((f) => f());
}

/** Admin-added categories (kept up to date by <CategoriesLoader />). */
export function useExtraCategories(): ExtraCategory[] {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => extras,
  );
}

export const extraCategory = (key: string) => extras.find((c) => c.key === key);

/** Loads the admin-added categories once and every few minutes. Mount once near the root. */
export function CategoriesLoader() {
  const q = useQuery({ queryKey: ['categories'], queryFn: () => api<ExtraCategory[]>('/categories', { auth: false }), staleTime: 5 * 60_000 });
  useEffect(() => {
    if (q.data) setExtras(q.data);
  }, [q.data]);
  return null;
}

type T = (key: never, vars?: Record<string, string | number>) => string;

/** Name to show for a category in the chosen language. `request` is what an "Other" owner typed. */
export function categoryLabel(id: CategoryId, t: T, lang: LangCode, request?: string | null): string {
  const tt = t as unknown as (k: string) => string;
  if (isBuiltin(id)) return tt(`cat_${id}`);
  if (id === OTHER) return request?.trim() || tt('cat_other');
  const c = extraCategory(id);
  return c?.names[lang] || c?.names.en || id.replace(/_/g, ' ');
}
