/**
 * WhataHotel! (Lorraine Travel, Virtuoso/STARS-style) VIP perks rates, shared by the hotel page's dates box, Rate Scout
 * and the Rate Scout card on Home. The API key stays on our Supabase function (whatahotel-rates); answers are ~1 KB
 * and cached there for 30 minutes. referCode=uncharted on every booking link tracks the booking to us.
 */
import WHATAHOTEL_IDS from './whatahotelIds.json';
import WHATAHOTEL_NAMES from './whatahotelNames.json';

export type PerksRate = { room: string; perks: string; total: number; currency: string; cancelBy: string; url: string };
export type PerksDates = { checkin: string; checkout: string; adults: number };

/** WhataHotel! hotel id for a StayOdds hotel, when it has one (about 1,380 hotels). */
export function perksIdFor(hotelId?: string | null): number | undefined {
  return hotelId ? (WHATAHOTEL_IDS as Record<string, number>)[hotelId] : undefined;
}

/** WhataHotel!'s own rates page for any dates (used when no live rate came back). */
export function whatahotelUrl(id: number, d: PerksDates): string {
  return `https://www.whatahotel.com/booking/showRates.cfm?hotelID=${id}&guests=${d.adults}&checkIn=${d.checkin}&checkOut=${d.checkout}&referCode=uncharted`;
}

/** "WhataHotel! EXTENDED STAYWITH BREAKFAST" → "WhataHotel! Extended stay with breakfast" */
export function cleanPerks(p: string): string {
  const s = p
    .replace(/(WhataHotel!\s*)+/gi, '')
    .replace(/STAYWITH/gi, 'STAY WITH')
    .replace(/\s+-\s*/g, ': ')
    .replace(/\s+/g, ' ')
    .trim();
  // a bare label ("Exclusive Rate", "Special offer") says nothing about the perks themselves
  if (!s || /^(exclusive|special|member|members|vip|best|preferred)?\s*(rate|offer|package|price)s?$/i.test(s)) return '';
  const lower = s === s.toUpperCase() ? s.toLowerCase() : s;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

const cache = new Map<string, PerksRate | null>();
/** the place name that worked for each hotel, so later lookups for other dates take one call */
const placeFor = new Map<number, string>();

/** Live perks rate (cheapest room) for one hotel and one set of dates. Failed lookups aren't remembered. */
export async function fetchPerksRate(id: number, name: string, city: string, d: PerksDates): Promise<PerksRate | null> {
  const k = `${id}|${d.checkin}|${d.checkout}|${d.adults}`;
  if (cache.has(k)) return cache.get(k) ?? null;
  // WhataHotel! finds hotels by name + a place. The first location part is often a neighbourhood or island, so try the
  // other parts too (country first) and stop at the first one that returns rates (usually one call).
  const parts = city.split(',').map((x) => x.trim()).filter(Boolean);
  // some hotels are only found under WhataHotel!'s own name ("Hotel Cipriani", not "Hotel Cipriani, A Belmond Hotel,
  // Venice"): all of Belmond showed no VIP price until 25 Dec 2026
  const askAs = (WHATAHOTEL_NAMES as Record<string, string>)[String(id)] || name;
  const known = placeFor.get(id);
  const tries = known ? [known] : Array.from(new Set(parts.length > 1 ? [...parts.slice(1).reverse(), parts[0]] : parts)).slice(0, 4);
  let failed = false;
  for (const place of tries) {
    try {
      const q = `id=${id}&name=${encodeURIComponent(askAs)}&city=${encodeURIComponent(place)}&checkin=${d.checkin}&checkout=${d.checkout}&adults=${d.adults}`;
      const res = await fetch(`https://yfupehkygkkccybefuam.supabase.co/functions/v1/whatahotel-rates?${q}`, { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        failed = true;
        continue;
      }
      const j = await res.json();
      const rates: PerksRate[] = (j?.rates || []).filter((x: PerksRate) => typeof x?.total === 'number' && x.total > 0);
      if (rates.length) {
        const best = rates.reduce((a, b) => (b.total < a.total ? b : a));
        placeFor.set(id, place);
        cache.set(k, best);
        return best;
      }
    } catch {
      failed = true;
    }
  }
  if (!failed) cache.set(k, null);
  return null;
}

// ---------- currency: perks rates come in the hotel's own currency (THB, MXN, IDR...), so compare in one ----------

let fxAll: Promise<Record<string, number>> | null = null;
/** Units of each currency per 1 USD, every currency the ECB publishes (free, Frankfurter). Empty when offline. */
export function loadAllFx(): Promise<Record<string, number>> {
  if (!fxAll)
    fxAll = fetch('https://api.frankfurter.dev/v1/latest?from=USD')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const out: Record<string, number> = { USD: 1, AED: 3.6725 };
        for (const [k, v] of Object.entries(j?.rates || {})) if (Number(v) > 0) out[k] = Number(v);
        if (Object.keys(out).length < 5) fxAll = null; // try again next time
        return out;
      })
      // the ECB has no rate for some hotel currencies (Maldives rufiyaa, riyals, dong, baht on some days): a second free
      // source fills those in, and the dollar pegs cover the rest when both are down
      .then(async (out) => {
        try {
          const r = await fetch('https://open.er-api.com/v6/latest/USD');
          const j = r.ok ? await r.json() : null;
          for (const [k, v] of Object.entries(j?.rates || {})) if (!out[k] && Number(v) > 0) out[k] = Number(v);
        } catch {}
        const PEGS: Record<string, number> = { SAR: 3.75, QAR: 3.64, OMR: 0.3845, BHD: 0.376, JOD: 0.709, MVR: 15.42, HKD: 7.8 };
        for (const [k, v] of Object.entries(PEGS)) if (!out[k]) out[k] = v;
        return out;
      })
      .catch(() => {
        fxAll = null;
        return { USD: 1, AED: 3.6725 } as Record<string, number>;
      });
  return fxAll;
}

/** amount in `from` → `to` using the ECB rates; null when either currency isn't known */
export function convert(amount: number, from: string, to: string, fx: Record<string, number>): number | null {
  if (from === to) return amount;
  if (!fx[from] || !fx[to]) return null;
  return (amount / fx[from]) * fx[to];
}
