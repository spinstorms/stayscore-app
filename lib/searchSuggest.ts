import { normText } from './fuzzy';
import type { Hotel } from './types';

/**
 * Predictive search (Oliver, 6 Dec 2026: typing "sing" should offer Singapore straight away).
 * Suggests places first (city, country, region), then brands, then hotel names, ranked by how well the typed text
 * matches (start of the name beats start of a later word) and how many hotels each covers.
 */
export type Suggestion = {
  label: string;
  kind: 'place' | 'brand' | 'hotel';
  count: number;
  /** the country a town is in, or where a hotel is */
  where?: string;
  /** whose photo goes with it: the hotel itself, or the one guests rate highest there */
  id?: string;
  photo?: string | null;
  brand?: string | null;
};
type Group = { label: string; count: number; best?: Hotel; where?: string };
const liked = (h?: Hotel) => (h ? (h.verifiedGuest?.licensed?.normalized100 ?? 0) + (h.thumbnail ? 1000 : 0) : -1);

type Entry = Suggestion & { norm: string; words: string[] };

let cacheFor: Hotel[] | null = null;
let cacheIndex: Entry[] = [];

function buildIndex(hotels: Hotel[]): Entry[] {
  const places = new Map<string, Group>();
  const brands = new Map<string, Group>();
  const add = (m: Map<string, Group>, h: Hotel, raw?: string | null, where?: string | null) => {
    const label = String(raw || '').trim();
    if (label.length < 2) return;
    const k = normText(label);
    if (!k) return;
    const cur = m.get(k);
    if (cur) {
      cur.count += 1;
      if (liked(h) > liked(cur.best)) cur.best = h;
    } else m.set(k, { label, count: 1, best: h, where: where && normText(where) !== k ? where : undefined });
  };
  for (const h of hotels) {
    // "Ubud, Bali" gives both Ubud and Bali
    for (const part of String(h.location || '').split(/,\s*/)) add(places, h, part, h.country);
    add(places, h, h.country);
    add(places, h, h.region);
    add(brands, h, h.brand);
  }
  const out: Entry[] = [];
  const push = (label: string, kind: Suggestion['kind'], count: number, h?: Hotel, where?: string) => {
    const norm = normText(label);
    out.push({ label, norm, words: norm.split(' '), kind, count, where, id: h?.id, photo: h?.thumbnail, brand: h?.brand });
  };
  places.forEach((v) => push(v.label, 'place', v.count, v.best, v.where));
  brands.forEach((v, k) => {
    if (!places.has(k)) push(v.label, 'brand', v.count, v.best);
  });
  for (const h of hotels) push(h.name, 'hotel', 1, h, [h.location, h.country].filter(Boolean).join(', '));
  return out;
}

export function suggestSearches(hotels: Hotel[], typed: string, max = 5, whole = false): Suggestion[] {
  const q = normText(typed);
  if (q.length < 2) return [];
  if (cacheFor !== hotels) {
    cacheIndex = buildIndex(hotels);
    cacheFor = hotels;
  }
  const kindRank = { place: 0, brand: 1, hotel: 2 } as const;
  const scored: { e: Entry; s: number }[] = [];
  for (const e of cacheIndex) {
    // typed in full: a box that waits for a tap (`whole`) offers the place itself first; a list that filters as you type
    // is showing it already
    if (e.norm === q && !(whole && e.kind !== 'hotel')) continue;
    let s = -1;
    if (e.norm === q) s = 4;
    else if (e.norm.startsWith(q)) s = 3;
    else if (e.words.some((w) => w.startsWith(q))) s = 2;
    if (s < 0) continue;
    scored.push({ e, s });
  }
  scored.sort(
    (a, b) =>
      b.s - a.s ||
      kindRank[a.e.kind] - kindRank[b.e.kind] ||
      b.e.count - a.e.count ||
      a.e.label.length - b.e.label.length
  );
  const seen = new Set<string>();
  const res: Suggestion[] = [];
  for (const { e } of scored) {
    // one brand, once: "The Ritz-Carlton" and "Marriott / Ritz-Carlton" are the Ritz-Carlton already in the list
    if (e.kind === 'brand' && e.label.includes(' / ')) continue;
    const same = e.kind === 'hotel' ? e.norm : e.norm.replace(/^the /, '');
    if (seen.has(same)) continue;
    seen.add(same);
    res.push({ label: e.label, kind: e.kind, count: e.count, where: e.where, id: e.id, photo: e.photo, brand: e.brand });
    if (res.length >= max) break;
  }
  return res;
}
