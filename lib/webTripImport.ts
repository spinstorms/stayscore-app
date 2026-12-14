import { importTripLocally } from './sync';

/**
 * "Open in the app" on stayodds.com's Trip Planner: the whole trip travels inside the link
 * (stayodds://import-trip?t=<base64url JSON>), so the hand-over needs no server and no bandwidth.
 * Payload: { v: 1, id, n: name, m?: month, s?: startDate, h: hotelIds, nt?: nights, r?: rates, l?: legs }
 */
function fromBase64Url(t: string): string {
  const b64 = t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4);
  const bin = globalThis.atob(b64);
  // UTF-8 bytes back to text (hotel and trip names can have accents)
  let pct = '';
  for (let i = 0; i < bin.length; i++) pct += '%' + bin.charCodeAt(i).toString(16).padStart(2, '0');
  return decodeURIComponent(pct);
}

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});

export function importWebTrip(token: string): boolean {
  try {
    const p = JSON.parse(fromBase64Url(decodeURIComponent(token)));
    const ids: string[] = Array.isArray(p?.h) ? p.h.filter((x: unknown) => typeof x === 'string' && x).slice(0, 40) : [];
    if (!ids.length) return false;
    const id = `web-${String(p.id || Date.now()).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)}`;
    const month = Number(p.m);
    const nights: Record<string, number> = {};
    for (const [k, v] of Object.entries(obj(p.nt))) if (Number(v) > 0) nights[k] = Math.min(60, Math.round(Number(v)));
    const rates: Record<string, number> = {};
    for (const [k, v] of Object.entries(obj(p.r))) if (Number(v) > 0) rates[k] = Number(v);
    const legs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj(p.l))) if (v && typeof v === 'object' && typeof (v as any).mode === 'string') legs[k.replace('>', '__')] = v;
    const meta: Record<string, unknown> = {
      nightsByHotel: nights,
      rateByHotel: rates,
      order: ids,
      legsByPair: legs,
      ...(typeof p.s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.s) ? { startDate: p.s } : {}),
    };
    void importTripLocally(
      {
        id,
        name: String(p.n || 'My trip').slice(0, 80),
        hotelIds: ids,
        ...(month >= 1 && month <= 12 ? { targetMonth: month } : {}),
        createdAt: Date.now(),
      },
      meta
    );
    return true;
  } catch {
    return false;
  }
}
