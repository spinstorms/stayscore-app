// @ts-ignore node --test reads the .ts file directly
import { kmBetween, type PlaneSeen } from './planeMath.ts';

/**
 * The plane followed live while its page is open (Oliver, 30 Dec 2026, with Plane Finder: "basically the height and speed and
 * things are changing in real time"). Our own server looks every few minutes; between its looks the phone itself asks adsb.lol,
 * free and with no key, for the call sign our server found. 500 looks a day for each connection, so it asks seldom at cruise,
 * where nothing changes, and stops well before the last one.
 */
const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : undefined);

/** one plane as adsb.lol sends it, in our own shape: the same rules as our server (_shared/air.ts) */
export function fromAdsbLol(x: Record<string, unknown> | undefined, now: number): PlaneSeen | null {
  const ago = typeof x?.seen_pos === 'number' ? x.seen_pos : 999;
  if (!x || typeof x.lat !== 'number' || typeof x.lon !== 'number' || ago > 120) return null;
  const ground = x.alt_baro === 'ground', feet = ground ? 0 : x.alt_baro ?? x.alt_geom;
  const p: PlaneSeen = {
    lat: x.lat, lng: x.lon, ground, at: Math.round(now - ago * 1000), source: 'adsb.lol',
    altM: typeof feet === 'number' ? Math.max(0, Math.round(feet * 0.3048)) : null,
    kmh: typeof x.gs === 'number' ? Math.round(x.gs * 1.852) : null,
    track: typeof x.track === 'number' ? Math.round(x.track) : null,
  };
  const call = String(x.flight ?? '').trim(), sq = String(x.squawk ?? '');
  if (/^[A-Z0-9]{3,8}$/.test(call)) p.callsign = call;
  // the three emergency codes are never shown, as on our server
  if (/^[0-7]{4}$/.test(sq) && !/^(7500|7600|7700)$/.test(sq)) p.squawk = sq;
  if (typeof x.r === 'string' && x.r) p.reg = x.r;
  if (ground) return p;
  const mach = num(x.mach, 0.3, 1), tas = num(x.tas, 80, 650), oat = num(x.oat, -95, 55), wd = num(x.wd, 0, 360), ws = num(x.ws, 0, 260);
  const aim = num(x.nav_altitude_mcp, 1000, 47000), up = num(x.baro_rate, -9000, 9000) ?? num(x.geom_rate, -9000, 9000), turn = num(x.track_rate, -8, 8);
  if (mach != null) p.mach = Math.round(mach * 100) / 100;
  if (tas != null) p.airKmh = Math.round(tas * 1.852);
  if (oat != null) p.outC = Math.round(oat);
  if (wd != null && ws != null) { p.windFrom = Math.round(wd); p.windKmh = Math.round(ws * 1.852); }
  if (aim != null) p.aimM = Math.round(aim * 0.3048);
  if (up != null) p.climbM = Math.round(up * 0.3048);
  if (turn != null && Math.abs(turn) >= 0.8) p.turn = turn > 0 ? 'right' : 'left';
  return p;
}

/** the new look with what only the earlier one knows: which plane it is, and the way it has flown, which grows with each look.
 *  Null when it can't be the same plane: another one can use the same call sign */
export function liveOn(had: PlaneSeen, p: PlaneSeen): PlaneSeen | null {
  if (p.at <= had.at) return null;
  if (kmBetween(had, p) > 40 + (1200 * (p.at - had.at)) / 3_600_000 || (had.reg && p.reg && had.reg !== p.reg)) return null;
  const trail = had.trail?.length ? [...had.trail] : undefined, end = trail?.[trail.length - 1];
  if (trail && end && kmBetween({ lat: end[0], lng: end[1] }, p) > 3) trail.push([p.lat, p.lng]);
  let profile = had.profile;
  if (profile?.length && !p.ground && p.altM != null && p.kmh != null) {
    const row: [number, number, number] = [p.at / 60_000, p.altM, p.kmh];
    // one point a minute; the last one is always the newest look, so the chart and the figures above it agree
    const before = profile[profile.length - 2];
    profile = before && row[0] - before[0] < 1 ? [...profile.slice(0, -1), row] : [...profile, row];
  }
  return { ...p, type: had.type, reg: had.reg ?? p.reg, name: had.name, built: had.built, trail, profile, source: had.source?.includes('adsb.lol') ? had.source : p.source };
}

/** the heights our server sends, then what this phone heard after them. The server reads the way flown every 15 minutes at most, and
 *  each of its answers wiped the phone's own newer minutes: a hole before the plane on the chart (Oliver, QF2, 31 Dec 2026) */
export function heardSince(server: PlaneSeen['profile'], mine: PlaneSeen['profile']): PlaneSeen['profile'] {
  if (!server?.length || !mine?.length) return server?.length ? server : mine;
  const end = server[server.length - 1][0];
  return [...server, ...mine.filter((r) => r[0] >= end + 1)];
}

/** only this flight's own way: the server starts at take-off, but where nobody hears planes on the ground (Delhi) it took in the
 *  same plane's flight out as well, London to Delhi under Delhi to London (30 Dec 2026) */
export function thisFlightOnly(p: PlaneSeen, from: { lat: number; lng: number }): PlaneSeen {
  const far = (p.trail ?? []).map(([lat, lng]) => kmBetween({ lat, lng }, from));
  const near = far.indexOf(Math.min(...far));
  if (near < 1 || far[0] - far[near] < 300) return p;
  // the heights have times, not places: it cannot have been longer in the air than at a slow 600 km/h
  const off = (p.at - (kmBetween(from, p) / 600) * 3_600_000 - 20 * 60_000) / 60_000;
  return { ...p, trail: p.trail?.slice(near), profile: p.profile?.filter((r) => r[0] >= off) };
}

/** what the free source says is left of today's looks */
let looksLeft = 500;
/** few enough left that OpenSky, with an allowance of its own, takes over */
export const looksLow = () => looksLeft < 130;
/** how long until the next look: a plane going up, coming down, turning or close to landing changes by the second. The 500 free
 *  looks a day belong to the whole internet connection, so every phone at home shares them: as they run low the looks come further
 *  apart, and never simply stop for the evening (Oliver's tent stood still, 30 Dec 2026) */
export function liveWait(p: PlaneSeen, /** km to go */ left: number, saving: boolean, spare = looksLeft, /** the page has just opened: quick at first, wherever the plane is */ first = false): number {
  const busy = Math.abs(p.climbM ?? 0) >= 60 || !!p.turn, near = left < 800;
  // every flight (Oliver, 30 Dec 2026: "one long haul is going to use up all the allowance in a day"): hours at one height and
  // speed need few looks, one in five minutes; going up, one a minute; the last hour every half minute as it comes down. Bangkok
  // watched the whole way takes about half a day's looks, a short flight about a fifth (the test flies them)
  const wait = first ? 30_000 : near ? (busy || left < 200 ? 30_000 : 60_000) : busy ? 60_000 : 300_000;
  return Math.max(wait, saving ? 60_000 : 0, spare < 60 ? 300_000 : spare < 130 ? 120_000 : spare < 250 && !near ? 60_000 : 0);
}

let restUntil = 0, refused = 0;
export async function askLive(name: string, /** by call sign, or by the plane's own registration before it leaves */ by: 'callsign' | 'reg' = 'callsign'): Promise<PlaneSeen | null> {
  if (Date.now() < restUntil) return null;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 7000);
  try {
    const res = await fetch(`https://api.adsb.lol/v2/${by}/${encodeURIComponent(name)}`, { signal: stop.signal });
    const spare = Number(res.headers.get('x-ratelimit-remaining') ?? NaN);
    if (!res.ok) {
      // it also refuses too many looks at once, from everyone on one Wi-Fi together: rest one minute, then two, four, up to an hour
      restUntil = Date.now() + Math.min(60, 2 ** refused++) * 60_000;
      return null;
    }
    refused = 0;
    if (Number.isFinite(spare) && res.headers.get('x-ratelimit-remaining') != null) looksLeft = spare;
    // the last few of the day are left alone: our server still looks every few minutes
    if (looksLeft < 10) restUntil = Date.now() + 3_600_000;
    const ac = (await res.json())?.ac as Record<string, unknown>[] | undefined;
    return ac?.length === 1 ? fromAdsbLol(ac[0], Date.now()) : null;
  } catch {
    restUntil = Date.now() + 60_000;
    return null;
  } finally {
    clearTimeout(timer);
  }
}
