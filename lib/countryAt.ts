/** Which country a point is in, worked out on the phone (no lookup). Coasts are drawn roughly, so a point just off the
 * coast takes the nearest country within about 25 km. */
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export type Ring = { iso: string; pts: Float32Array; x0: number; x1: number; y0: number; y1: number };

/** the outlines as plain points, one ring at a time */
export function decodeRings(shapes: Record<string, string>): Ring[] {
  const val = new Uint8Array(128);
  for (let i = 0; i < 64; i++) val[A.charCodeAt(i)] = i;
  const out: Ring[] = [];
  for (const [iso, all] of Object.entries(shapes)) {
    for (const s of all.split(' ')) {
      const nums: number[] = [];
      let v = 0;
      let sh = 0;
      for (let i = 0; i < s.length; i++) {
        const c = val[s.charCodeAt(i)];
        v |= (c & 31) << sh;
        sh += 5;
        if (!(c & 32)) {
          nums.push(v & 1 ? -(v >> 1) : v >> 1);
          v = 0;
          sh = 0;
        }
      }
      const pts = new Float32Array(nums.length);
      const r: Ring = { iso, pts, x0: 999, x1: -999, y0: 999, y1: -999 };
      let x = 0;
      let y = 0;
      for (let i = 0; i < nums.length; i += 2) {
        x += nums[i];
        y += nums[i + 1];
        const X = (pts[i] = x / 50);
        const Y = (pts[i + 1] = y / 50);
        if (X < r.x0) r.x0 = X;
        if (X > r.x1) r.x1 = X;
        if (Y < r.y0) r.y0 = Y;
        if (Y > r.y1) r.y1 = Y;
      }
      out.push(r);
    }
  }
  return out;
}

export function makeCountryAt(shapes: Record<string, string>): (lat: number, lng: number) => string | null {
  let rings: Ring[] | null = null;
  const load = () => decodeRings(shapes);
  return (lat, lng) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
    // the outlines draw the Vatican a kilometre too far west
    if (lat > 41.9002 && lat < 41.9075 && lng > 12.4457 && lng < 12.4584) return 'VA';
    rings ??= load();
    // the smallest country that holds the point: San Marino, Lesotho and the Vatican sit inside another's outline
    let hit: string | null = null;
    let area = Infinity;
    for (const r of rings) {
      // the Vatican and Monaco are smaller than the steps the outlines are drawn in: their box is enough
      if (r.x1 - r.x0 < 0.05 && r.y1 - r.y0 < 0.05 && lng > r.x0 - 0.006 && lng < r.x1 + 0.006 && lat > r.y0 - 0.006 && lat < r.y1 + 0.006) {
        hit = r.iso;
        area = 0;
        continue;
      }
      if (lng < r.x0 || lng > r.x1 || lat < r.y0 || lat > r.y1) continue;
      let inside = false;
      const p = r.pts;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        if (p[i + 1] > lat !== p[j + 1] > lat && lng < ((p[j] - p[i]) * (lat - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
      }
      const a = (r.x1 - r.x0) * (r.y1 - r.y0);
      if (inside && a < area) {
        hit = r.iso;
        area = a;
      }
    }
    if (hit) return hit;
    const kx = Math.cos((lat * Math.PI) / 180);
    let best = 0.23;
    for (const r of rings) {
      if (lng < r.x0 - 0.6 || lng > r.x1 + 0.6 || lat < r.y0 - 0.3 || lat > r.y1 + 0.3) continue;
      const p = r.pts;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const ax = (p[j] - lng) * kx;
        const ay = p[j + 1] - lat;
        const dx = (p[i] - p[j]) * kx;
        const dy = p[i + 1] - p[j + 1];
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (d < best) {
          best = d;
          hit = r.iso;
        }
      }
    }
    return hit;
  };
}
