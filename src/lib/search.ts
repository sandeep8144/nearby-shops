import { LANG_CODES } from '@/i18n/languages';
import { STRINGS } from '@/i18n/strings';
import type { ProductRow } from './api/types';
import { CATEGORIES, dictItem, DICTIONARY } from './catalog';
import type { CategoryId } from './types';

/** Lower-case and strip Latin accents only; Indic vowel signs must stay intact. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hit(term: string | undefined, q: string): boolean {
  if (!term) return false;
  const t = normalize(term);
  return t.includes(q) || (q.length >= 3 && t.length >= 3 && q.includes(t));
}

/**
 * Categories a query refers to, in any language — "fish", "ମାଛ", "मछली", "pescado"
 * all give `fish`; "chai" or "ଚା" give `tea`.
 */
export function categoriesFor(query: string): CategoryId[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  return CATEGORIES.filter((c) => {
    const labels = LANG_CODES.map((l) => (STRINGS[l] as Record<string, string | undefined>)[`cat_${c.id}`]);
    return [...labels, ...c.keywords].some((term) => hit(term, q));
  }).map((c) => c.id);
}

/** Every name a product is known by: owner's names in all languages + catalogue names/aliases. */
export function productTerms(p: Pick<ProductRow, 'names' | 'catalog_key'>): string[] {
  const d = dictItem(p.catalog_key ?? undefined);
  return [
    ...(Object.values(p.names).filter(Boolean) as string[]),
    ...(d ? (Object.values(d.names).filter(Boolean) as string[]) : []),
    ...(d?.aliases ?? []),
  ];
}

export function productMatches(p: Pick<ProductRow, 'names' | 'catalog_key'>, query: string): boolean {
  const q = normalize(query);
  return !q || productTerms(p).some((t) => normalize(t).includes(q));
}

/** Exact dictionary match for a name the owner typed freely. */
export function findDictKey(name: string): string | undefined {
  const q = normalize(name);
  if (!q) return undefined;
  return DICTIONARY.find((d) => [...(Object.values(d.names) as string[]), ...(d.aliases ?? [])].some((t) => normalize(t) === q))?.key;
}
