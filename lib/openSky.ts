import type { PlaneSeen } from './planeMath';

/**
 * OpenSky (opensky-network.org), asked by the phone itself and only when our server says nobody else hears the plane. It is
 * strong where adsb.lol has no receivers (all of Delhi, 27 Dec 2026), and it does not answer servers in the cloud, so ours
 * can't ask. Only a piece of sky is asked about, never a flight number: which plane it is, is worked out here on the phone.
 * No key: 400 credits a day for each connection, 3 for a look this size. For non-commercial use, so it stops with the paywall.
 */
type P = { lat: number; lng: number };
const TALL = 5; // degrees each way, about 550 km: the times can be an hour out
let restUntil = 0;

/** one row of OpenSky's list (metres, and metres a second) in the shape our own server uses */
export function fromOpenSky(s: unknown[], now: number): (PlaneSeen & { callsign?: string }) | null {
  const n = (i: number) => (typeof s?.[i] === 'number' ? (s[i] as number) : null);
  const lng = n(5), lat = n(6), at = n(3);
  if (lng == null || lat == null || at == null || now - at * 1000 > 5 * 60_000) return null;
  const ground = !!s[8], high = n(13) ?? n(7), fast = n(9), track = n(10), up = n(11);
  const call = String(s[1] ?? '').trim(), sq = String(s[14] ?? '');
  return {
    lat, lng, ground, at: Math.min(at * 1000, now), source: 'OpenSky',
    altM: ground ? 0 : high == null ? null : Math.max(0, Math.round(high)),
    kmh: fast == null ? null : Math.round(fast * 3.6),
    track: track == null ? null : Math.round(track),
    ...(/^[A-Z0-9]{3,8}$/.test(call) ? { callsign: call } : {}),
    // the three emergency codes are never shown, as on our server
    ...(/^[0-7]{4}$/.test(sq) && !/^(7500|7600|7700)$/.test(sq) ? { squawk: sq } : {}),
    ...(!ground && up != null ? { climbM: Math.round(up * 60) } : {}),
  };
}

export async function askOpenSky(calls: string[], near: P): Promise<PlaneSeen | null> {
  const now = Date.now();
  if (!calls.length || now < restUntil) return null;
  const r = (v: number) => Math.round(v), wide = Math.min(20, TALL / Math.max(0.25, Math.cos((near.lat * Math.PI) / 180)));
  const box = { lamin: Math.max(-90, r(near.lat - TALL)), lamax: Math.min(90, r(near.lat + TALL)), lomin: Math.max(-180, r(near.lng - wide)), lomax: Math.min(180, r(near.lng + wide)) };
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 9000);
  try {
    const res = await fetch(`https://opensky-network.org/api/states/all?${Object.entries(box).map(([k, v]) => `${k}=${v}`).join('&')}`, { signal: stop.signal });
    if (!res.ok) {
      restUntil = now + (res.status === 429 ? 3 * 3600_000 : 15 * 60_000);
      return null;
    }
    const rows = ((await res.json())?.states ?? []) as unknown[][];
    const row = rows.find((x) => calls.includes(String(x?.[1] ?? '').trim()));
    return row ? fromOpenSky(row, now) : null;
  } catch {
    restUntil = now + 15 * 60_000;
    return null;
  } finally {
    clearTimeout(timer);
  }
}
