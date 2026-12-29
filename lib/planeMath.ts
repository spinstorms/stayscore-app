/** the plane's last heard position, moved on by its own speed (the same sums as assets/flight/page.js on the website) */
export interface PlaneSeen { lat: number; lng: number; altM: number | null; kmh: number | null; track: number | null; ground: boolean; at: number; /** the line it has really flown, [lat, lng] */ trail?: [number, number][];
  /** its height and speed on the way: [minutes since 1970, metres, km/h] */ profile?: [number, number, number][];
  /** what the plane sends about itself; anything it does not send is left out */
  type?: string | null; reg?: string | null; name?: string; built?: number; callsign?: string; squawk?: string; mach?: number; airKmh?: number; outC?: number; windFrom?: number; windKmh?: number; aimM?: number; climbM?: number; turn?: 'left' | 'right';
  /** the network that heard it: "adsb.lol", "OpenSky" */ source?: string }
export interface PlaneNow { lat: number; lng: number; altM: number | null; kmh: number | null; done: number; left: number; part: number; trail?: [number, number][]; profile?: PlaneSeen['profile']; at: number; said: Omit<PlaneSeen, 'lat' | 'lng' | 'trail' | 'profile'> }
type P = { lat: number; lng: number };
const R = Math.PI / 180;

export function kmBetween(a: P, b: P): number {
  const s = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lng - a.lng) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** null when nothing was heard in the last 12 minutes, or the plane is on the ground */
export function movedOn(p: PlaneSeen | null, from: P, to: P, now: number): PlaneNow | null {
  if (!p || p.ground || now - p.at > 12 * 60_000) return null;
  const go = p.kmh && p.track != null ? (p.kmh * Math.max(0, now - p.at)) / 3_600_000 : 0;
  const lat = p.lat + (go * Math.cos((p.track ?? 0) * R)) / 111.2;
  const lng = p.lng + (go * Math.sin((p.track ?? 0) * R)) / (111.2 * Math.max(0.1, Math.cos(p.lat * R)));
  const done = kmBetween(from, { lat, lng }), left = kmBetween({ lat, lng }, to);
  return { lat, lng, altM: p.altM, kmh: p.kmh, done, left, part: Math.min(0.985, Math.max(0.002, done / Math.max(1, done + left))), trail: p.trail, profile: p.profile, at: p.at, said: p };
}

/**
 * Where the map looks when the plane is really heard (Oliver, 28 Dec 2026: "it should zoom in on the plane when you know where it is"):
 * round the plane at cruise, and closer and closer on the way in until the plane and the airport share the picture, so a plane
 * going round before it lands is seen going round. `kmAcross` is what the shorter side of the open part of the map shows.
 */
export function followView(plane: P, to: P): { lat: number; lng: number; kmAcross: number } {
  const left = kmBetween(plane, to);
  if (left > 250) return { lat: plane.lat, lng: plane.lng, kmAcross: 600 };
  const part = left < 120 ? 0.5 : (0.5 * (250 - left)) / 130; // from the plane alone to half way to the airport
  const dLng = ((to.lng - plane.lng + 540) % 360) - 180;
  return { lat: plane.lat + (to.lat - plane.lat) * part, lng: plane.lng + dLng * part, kmAcross: Math.max(24, Math.min(600, left * 2.4)) };
}

/**
 * Is this phone on the plane? Its own location near the route is not enough: at home by the airport where the plane will land,
 * the flight board put the plane over your house with "13 mi" to go and seven hours left (29 Dec 2026). So not when
 * - the plane can't have come this far in the time, or is far ahead of where its times put it (late is fine: a delay the
 *   phone hasn't heard of, with no internet), or
 * - the phone hardly moved between two looks. The very same spot twice says nothing: by a window that is an old fix again.
 */
export function gpsOnBoard(x: { flownKm: number; dueKm: number; minutes: number; before?: P & { at: number } | null; here: P & { at: number } }): boolean {
  if (x.flownKm > 150 + (1150 * Math.max(0, x.minutes)) / 60) return false;
  if (x.flownKm - x.dueKm > 900) return false;
  if (x.before) {
    const moved = kmBetween(x.before, x.here), mins = (x.here.at - x.before.at) / 60_000;
    if (mins >= 0.3 && moved > 0 && moved / mins < 1.5) return false;
  }
  return true;
}
