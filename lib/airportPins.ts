/** Which airports a map has room to name. Busiest first, and a name never stands on another one. Pure, so it can be tested. */
export interface Pin { code: string; lat: number; lng: number }

const away = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** how many degrees of the map one name covers, at this zoom. Apple's zoom is a span (360 / 2^zoom over the map's width), Google's a tile size */
export const nameSpan = (apple: boolean, zoom: number, width: number, name = 54): number => (apple ? (name / Math.max(1, width)) * Math.min(150, 360 / Math.pow(2, zoom)) : (name * 360) / (256 * Math.pow(2, zoom)));

/** `face`: the middle of a whole globe. Its edge squeezes places together and hides the far side, so names are kept apart as they are seen */
export function roomFor<T extends Pin>(list: readonly T[], span: number, keep?: string | null, face?: { lat: number; lng: number } | null): T[] {
  const out: T[] = [];
  if (face) {
    const R = Math.PI / 180, seen = (p: Pin) => {
      const d = (p.lng - face.lng) * R, a = face.lat * R, b = p.lat * R;
      return { x: (Math.cos(b) * Math.sin(d)) / R, y: (Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)) / R, near: Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(d) };
    };
    const at: { x: number; y: number }[] = [];
    for (const p of [...list].sort((a, b) => Number(b.code === keep) - Number(a.code === keep))) {
      const q = seen(p);
      if (p.code !== keep && (q.near < 0.3 || at.some((o) => Math.abs(o.x - q.x) < span && Math.abs(o.y - q.y) < span * 0.6))) continue;
      out.push(p); at.push(q);
    }
    return out;
  }
  const first = keep ? list.filter((p) => p.code === keep) : [];
  for (const p of [...first, ...list.filter((p) => p.code !== keep)]) {
    const wide = Math.max(0.2, Math.cos((p.lat * Math.PI) / 180));
    if (out.every((q) => away(p.lng, q.lng) * wide > span || Math.abs(p.lat - q.lat) > span * 0.6)) out.push(p);
  }
  return out;
}
