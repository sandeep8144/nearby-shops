import type { LangCode } from '@/i18n/languages';
import { dictItem } from './catalog';

/** Everyday items used as rotating search examples, shown in the person's own language. */
const HINT_KEYS = ['rice', 'rohu', 'milk', 'tea', 'potato', 'bread', 'egg', 'onion', 'mango', 'paneer'];

export function searchHints(lang: LangCode): string[] {
  return HINT_KEYS.map((k) => {
    const d = dictItem(k);
    return d?.names[lang] ?? d?.names.en ?? k;
  });
}

/** e.g. "Rice, Rohu fish, Milk…" in the chosen language, for placeholders. */
export function hintList(lang: LangCode, n = 3): string {
  return `${searchHints(lang).slice(0, n).join(', ')}…`;
}
