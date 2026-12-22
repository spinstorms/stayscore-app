/**
 * Which of our own films is about which hotel. Oliver 22 Dec 2026: the "Latest filmed stay" widget stopped working when
 * the Reykjavik EDITION review came out. Its title says "Reykjavik EDITION Review…", the hotel is "The Reykjavik
 * EDITION", and the old check wanted the whole name inside the title, so the widget lost the hotel (no photo, no score,
 * tap only opened Watch) and the hotel page had no film either (its review row has no video id).
 */
const STOP = new Set(['the', 'a', 'an', 'hotel', 'resort', 'and', 'spa', 'by', 'at', 'of', 'de', 'la', 'le', '&', 'collection', 'luxury']);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** where in the title this hotel is named (word index), or -1. Every meaningful word of its name must be there, or
 * the first three for long names ("Four Seasons Hotel Bangkok at Chao Phraya River" -> four seasons bangkok). A name
 * that only comes after "than", "of", "vs" is a comparison, not the film's hotel ("HALF the Price of St. Regis"). */
export function filmNamePos(title: string, hotelName: string): number {
  const tw = words(title);
  const core = words(hotelName).filter((w) => !STOP.has(w));
  if (!core.length) return -1;
  const need = core.length > 3 ? core.slice(0, 3) : core;
  const idx = need.map((w) => tw.indexOf(w));
  if (idx.some((i) => i < 0)) return -1;
  const first = Math.min(...idx);
  if (['than', 'of', 'vs', 'versus'].includes(tw[first - 1] ?? '')) return -1;
  return first;
}

export function filmIsAbout(title: string, hotelName: string): boolean {
  return filmNamePos(title, hotelName) >= 0;
}

/** the visited hotel a film is about (by video id first, then the hotel named earliest in the title) */
export function hotelForFilm<H extends { name: string; videoId?: string; visitedByUs?: boolean }>(
  film: { id?: string; title: string },
  hotels: H[]
): H | undefined {
  const byId = film.id ? hotels.find((h) => h.visitedByUs && h.videoId === film.id) : undefined;
  if (byId) return byId;
  let best: H | undefined;
  let bestPos = Infinity;
  for (const h of hotels) {
    if (!h.visitedByUs) continue;
    const pos = filmNamePos(film.title, h.name);
    if (pos >= 0 && (pos < bestPos || (pos === bestPos && best && h.name.length > best.name.length))) {
      best = h;
      bestPos = pos;
    }
  }
  return best;
}
