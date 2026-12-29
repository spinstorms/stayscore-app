/** Which corner of a full screen flight map is clear for the panel of facts (Oliver, 29 Dec 2026: "in the opposite corner
 *  to where it's flying"). Points on screen in, one of the given places out. */
export type Spot = { x: number; y: number };
export type MapSpots = { plane: Spot | null; path: Spot[]; /** where in the path the plane is */ at: number };
export type Place = { id: string; x: number; y: number };

const inside = (p: Spot, r: Place, w: number, h: number, room: number) => p.x > r.x - room && p.x < r.x + w + room && p.y > r.y - room && p.y < r.y + h + room;

export function clearCorner(spots: MapSpots | null, places: Place[], w: number, h: number, now?: string): string {
  const first = places.find((p) => p.id === now) ?? places[0];
  if (!spots || !spots.path.length) return first.id;
  const { path, plane } = spots;
  const line: Spot[] = [];
  for (let i = 1; i < path.length; i++) for (let k = 0; k < 6; k++) line.push({ x: path[i - 1].x + ((path[i].x - path[i - 1].x) * k) / 6, y: path[i - 1].y + ((path[i].y - path[i - 1].y) * k) / 6 });
  line.push(path[path.length - 1]);
  // a point well ahead of the plane, the way it is going
  const from = plane ?? path[Math.min(path.length - 1, Math.max(0, spots.at))], on = path.slice(spots.at + 1).find((p) => Math.hypot(p.x - from.x, p.y - from.y) > 60) ?? path[path.length - 1];
  const long = Math.hypot(on.x - from.x, on.y - from.y) || 1;
  const ahead = { x: from.x + ((on.x - from.x) / long) * 220, y: from.y + ((on.y - from.y) / long) * 220 };
  const score = (r: Place) => {
    const covered = line.filter((p) => inside(p, r, w, h, 10)).length;
    const mid = { x: r.x + w / 2, y: r.y + h / 2 };
    // over the plane is worst, then over its line, then on the side it is flying to
    return (plane && inside(plane, r, w, h, 46) ? 100 : 0) + (covered ? 4 + Math.min(4, covered / 8) : 0) - Math.min(3, Math.hypot(mid.x - ahead.x, mid.y - ahead.y) / 250);
  };
  const best = places.map((r) => ({ id: r.id, n: score(r) })).sort((a, b) => a.n - b.n)[0];
  // it only moves for a clear gain, so it never jumps to and fro
  return now && places.some((p) => p.id === now) && score(first) - best.n < 0.6 ? first.id : best.id;
}

/** Points on screen for a flat (Mercator) map that shows `perPt` degrees of longitude in each point */
export function onScreen(p: { lat: number; lng: number }, mid: { lat: number; lng: number }, perPt: number, w: number, h: number): Spot {
  const my = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360)) * 180) / Math.PI;
  const dx = ((((p.lng - mid.lng) % 360) + 540) % 360) - 180;
  return { x: w / 2 + dx / perPt, y: h / 2 - (my(p.lat) - my(mid.lat)) / perPt };
}
