/** The hotels whose names share the most words with a link's name, best first: a rare word counts for more than "hotel". */
export function closestHotels<H extends { id: string; name: string; location?: string | null }>(asked: string, hotels: H[], score: (h: H) => number, max = 3): H[] {
  const words = (x: string) => new Set(x.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !/^(the|and|of|by|de|la|le|hotel|resort|spa)$/.test(w)));
  const want = words(asked);
  const all = hotels.map((h) => ({ h, has: words(`${h.id} ${h.name} ${h.location ?? ''}`) }));
  const worth = new Map([...want].map((w) => [w, Math.log(1 + hotels.length / (1 + all.filter((a) => a.has.has(w)).length))]));
  return all
    .map(({ h, has }) => ({ h, near: [...want].reduce((n, w) => n + (has.has(w) ? worth.get(w)! : 0), 0) }))
    .sort((a, b) => b.near - a.near || score(b.h) - score(a.h))
    .slice(0, max)
    .map((x) => x.h);
}
