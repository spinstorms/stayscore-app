/**
 * "Nearby: Gili Islands" on a hotel that is on the Gili Islands (Oliver, 28 Dec 2026: "of course the Gili Islands are
 * nearby"). A place is where you already are when every word that names it is in the hotel's own address or name. Words
 * for the kind of area don't count; a beach, a temple or a lake stays a sight ("Kuta Beach" in Kuta).
 */
const AREA = new Set(['the', 'of', 'and', 'de', 'la', 'le', 'el', 'island', 'islands', 'isle', 'isles', 'islet', 'atoll', 'town', 'city', 'village', 'district', 'region', 'province', 'regency', 'municipality', 'county', 'subdistrict', 'commune', 'archipelago', 'peninsula', 'area', 'old']);
const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function isWhereYouAre(name: string, hotel: { name?: string | null; location?: string | null; country?: string | null }): boolean {
  const own = words(name).filter((w) => !AREA.has(w));
  if (!own.length) return false;
  const here = new Set(words([hotel.name, hotel.location, hotel.country].filter(Boolean).join(' ')));
  return own.every((w) => here.has(w));
}
