/**
 * Fills in a product's name in the other app languages (e.g. "Basmati rice" → "ବାସମତି ଚାଉଳ").
 * Uses Google Translate's free web endpoint: only the product name is sent, nothing about the
 * shop or its customers. If it can't be reached, the names the owner typed are kept as they are.
 */
export const NAME_LANGS = ['en', 'hi', 'or', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'es', 'fr', 'ar', 'zh'];
const GOOGLE_CODE = { zh: 'zh-CN' };

const cache = new Map(); // `${from}|${to}|${text}` → result
const MAX_CACHE = 5000;

async function one(text, from, to) {
  const key = `${from}|${to}|${text.toLowerCase()}`;
  if (cache.has(key)) return cache.get(key);
  const url =
    'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t' +
    `&sl=${GOOGLE_CODE[from] ?? from}&tl=${GOOGLE_CODE[to] ?? to}&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`translate ${res.status}`);
  const data = await res.json();
  const out = (data?.[0] ?? [])
    .map((s) => s?.[0] ?? '')
    .join('')
    .replace(/[\s|।॥.]+$/u, '')
    .trim();
  if (!out) return null;
  if (cache.size > MAX_CACHE) cache.clear();
  cache.set(key, out);
  return out;
}

/** Latin spelling → that language's script, e.g. "anda" → "ଅଣ୍ଡା" (Google Input Tools). */
async function transliterate(text, lang) {
  const key = `tl|${lang}|${text.toLowerCase()}`;
  if (cache.has(key)) return cache.get(key);
  const url = `https://inputtools.google.com/request?itc=${lang}-t-i0-und&num=1&text=${encodeURIComponent(text)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`transliterate ${res.status}`);
  const data = await res.json();
  const out = data?.[0] === 'SUCCESS' ? data[1]?.[0]?.[1]?.[0]?.trim() : null;
  if (out) cache.set(key, out);
  return out || null;
}

const INDIC = ['hi', 'or', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa'];
const latinOnly = (v) => /^[ -~]+$/.test(v);

/**
 * Returns `names` with every missing language filled in. `from` is the language the owner typed.
 * Never throws: languages that fail are simply left out.
 */
export async function fillNames(input, from) {
  const names = { ...(input ?? {}) };
  // English letters typed into an Indian-language box ("basmati chaulo" as Odia) are a spelling,
  // not English: write it in that language's script first, then translate from there.
  for (const l of INDIC) {
    const v = names[l]?.trim();
    if (!v || !latinOnly(v)) continue;
    const native = await transliterate(v, l).catch(() => null);
    if (native) names[l] = native;
    else {
      if (!names.en?.trim()) names.en = v;
      delete names[l];
      if (from === l) from = 'en';
    }
  }
  const src = names?.[from]?.trim() ? from : Object.keys(names ?? {}).find((k) => names[k]?.trim());
  if (!src) return names;
  const text = names[src].trim().slice(0, 120);
  const missing = NAME_LANGS.filter((l) => l !== src && !names[l]?.trim());
  const results = await Promise.allSettled(missing.map((l) => one(text, src, l)));
  const out = { ...names };
  missing.forEach((l, i) => {
    const r = results[i];
    if (r.status === 'fulfilled' && r.value) out[l] = r.value;
  });
  return out;
}
