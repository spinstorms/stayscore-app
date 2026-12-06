import { normText } from './fuzzy';
import type { Hotel } from './types';

/**
 * Predictive search (Oliver, 6 Dec 2026: typing "sing" should offer Singapore straight away).
 * Suggests places first (city, country, region), then brands, then hotel names, ranked by how well the typed text
 * matches (start of the name beats start of a later word) and how many hotels each covers.
 */
export type Suggestion = { label: string; kind: 'place' | 'brand' | 'hotel'; count: number };

type Entry = { label: string; norm: string; words: string[]; kind: Suggestion['kind']; count: number };

let cacheFor: Hotel[] | null = null;
let cacheIndex: Entry[] = [];

function buildIndex(hotels: Hotel[]): Entry[] {
  const places = new Map<string, { label: string; count: number }>();
  const brands = new Map<string, { label: string; count: number }>();
  const add = (m: Map<string, { label: string; count: number }>, raw?: string | null) => {
    const label = String(raw || '').trim();
    if (label.length < 2) return;
    const k = normText(label);
    if (!k) return;
    const cur = m.get(k);
    if (cur) cur.count += 1;
    else m.set(k, { label, count: 1 });
  };
  for (const h of hotels) {
    // "Ubud, Bali" gives both Ubud and Bali
    for (const part of String(h.location || '').split(/,\s*/)) add(places, part);
    add(places, h.country);
    add(places, h.region);
    add(brands, h.brand);
  }
  const out: Entry[] = [];
  const push = (label: string, kind: Suggestion['kind'], count: number) => {
    const norm = normText(label);
    out.push({ label, norm, words: norm.split(' '), kind, count });
  };
  places.forEach((v) => push(v.label, 'place', v.count));
  brands.forEach((v, k) => {
    if (!places.has(k)) push(v.label, 'brand', v.count);
  });
  for (const h of hotels) push(h.name, 'hotel', 1);
  return out;
}

export function suggestSearches(hotels: Hotel[], typed: string, max = 5): Suggestion[] {
  const q = normText(typed);
  if (q.length < 2) return [];
  if (cacheFor !== hotels) {
    cacheIndex = buildIndex(hotels);
    cacheFor = hotels;
  }
  const kindRank = { place: 0, brand: 1, hotel: 2 } as const;
  const scored: { e: Entry; s: number }[] = [];
  for (const e of cacheIndex) {
    if (e.norm === q) continue; // already typed in full
    let s = -1;
    if (e.norm.startsWith(q)) s = 3;
    else if (e.words.some((w) => w.startsWith(q))) s = 2;
    else if (q.length >= 4 && e.norm.includes(q)) s = 1;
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
    if (seen.has(e.norm)) continue;
    seen.add(e.norm);
    res.push({ label: e.label, kind: e.kind, count: e.count });
    if (res.length >= max) break;
  }
  return res;
}
