import { randomUUID } from 'node:crypto';

/**
 * Product photo search for shop owners, using Openverse (https://openverse.org): millions of
 * freely licensed photos (Creative Commons / public domain, mostly Flickr and Wikimedia Commons).
 * No API key needed. Google Images can't be used this way: its results are mostly copyrighted
 * and its API is paid.
 *
 * Results are remembered for 30 minutes under a random id; the app sends back only that id, so
 * the server never downloads an address chosen by the app (no SSRF).
 */
const UA = 'NearbyShops/1.0 (product photo search)';
const TTL = 30 * 60_000;
const cache = new Map(); // id -> { sources: string[], credit, expires }

/** Wikimedia Commons serves any photo resized on request: ask for a small version. */
function wikimediaSized(url, width) {
  const m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^/?#]+)$/.exec(url ?? '');
  if (!m || /\.svg$/i.test(m[3])) return null;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${m[1]}/${m[2]}/${m[3]}/${width}px-${m[3]}`;
}

function sweep() {
  const now = Date.now();
  for (const [k, v] of cache) if (v.expires < now) cache.delete(k);
}

export async function searchPhotos(query) {
  sweep();
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=20&mature=false`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`photo search failed: ${res.status}`);
  const data = await res.json();
  return (data.results ?? [])
    .filter((r) => r.thumbnail || r.url)
    .map((r) => {
      const id = randomUUID();
      const credit = [r.creator || 'Unknown', `${(r.license ?? '').toUpperCase()} ${r.license_version ?? ''}`.trim(), r.source].filter(Boolean).join(' · ');
      // Download order when chosen: 500 px (Wikimedia only serves standard widths) from Wikimedia, Openverse's thumbnail, then the original (if ≤ 5 MB).
      const sources = [wikimediaSized(r.url, 500), r.thumbnail, r.url].filter(Boolean);
      cache.set(id, { sources, credit, expires: Date.now() + TTL });
      return { id, title: r.title ?? '', thumb_url: wikimediaSized(r.url, 330) ?? r.thumbnail ?? r.url, credit };
    });
}

/** Downloads a photo previously returned by searchPhotos. */
export async function downloadPhoto(id) {
  const hit = cache.get(id);
  if (!hit || hit.expires < Date.now()) return null;
  for (const src of hit.sources) {
    try {
      const res = await fetch(src, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(20_000) });
      if (!res.ok) continue;
      const mime = (res.headers.get('content-type') ?? '').split(';')[0].trim();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;
      if (Number(res.headers.get('content-length') ?? 0) > 5 * 1024 * 1024) continue;
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length > 5 * 1024 * 1024) continue;
      return { buffer, mimetype: mime, size: buffer.length, credit: hit.credit };
    } catch {
      // try the next source
    }
  }
  return null;
}
