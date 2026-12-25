/**
 * Past trips from the dates and places of the phone's own photos (Oliver 25 Dec). It only ever sees when and where a
 * picture was taken, never the picture, and nothing leaves the phone. Pure, so it can be tested.
 */
export type PhotoPoint = [ms: number, lat: number, lng: number];
export interface PastVisit {
  id: string;
  /** ISO country, "JP" */
  country: string;
  /** local days, YYYY-MM-DD */
  from: string;
  to: string;
  /** the middle of where the photos were */
  lat: number;
  lng: number;
  photos: number;
  /** hotels it looks like you slept at, best first */
  hotelIds: string[];
}
type HotelAt = { id: string; lat: number; lng: number };
const DAY = 86400000;
const kmOf = (a: number, b: number, c: number, d: number) => Math.hypot((a - c) * 111.2, (b - d) * 111.2 * Math.cos((a * Math.PI) / 180));
/** the day and hour where the photo was taken, near enough, from how far round the world it is */
const local = (ms: number, lng: number) => new Date(ms + Math.round(lng / 15) * 3600000);
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export function visitsFromPhotos(points: PhotoPoint[], countryAt: (lat: number, lng: number) => string | null, hotels: HotelAt[], homeCountry?: string | null, guessHome = true): { home: string | null; visits: PastVisit[] } {
  const memo = new Map<string, string | null>();
  const cc = (lat: number, lng: number) => {
    const k = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    if (!memo.has(k)) memo.set(k, countryAt(lat, lng));
    return memo.get(k)!;
  };
  const rows = points
    .filter((p) => Number.isFinite(p[0]) && Math.abs(p[1]) <= 90 && Math.abs(p[2]) <= 180 && !(p[1] === 0 && p[2] === 0))
    .sort((a, b) => a[0] - b[0])
    .map(([ms, lat, lng]) => ({ ms, lat, lng, day: isoDay(local(ms, lng)), hour: local(ms, lng).getUTCHours(), c: cc(lat, lng) }))
    .filter((r): r is typeof r & { c: string } => !!r.c);
  const days = new Map<string, Set<string>>();
  for (const r of rows) (days.get(r.c) ?? days.set(r.c, new Set()).get(r.c)!).add(r.day);
  const home = homeCountry || (guessHome ? [...days.entries()].sort((a, b) => b[1].size - a[1].size)[0]?.[0] : null) || null;
  // a grid of hotels, so ten thousand photos don't each look at four thousand hotels
  const grid = new Map<string, HotelAt[]>();
  const cell = (lat: number, lng: number) => `${Math.floor(lat * 100)},${Math.floor(lng * 100)}`;
  for (const h of hotels) if (Number.isFinite(h.lat) && Number.isFinite(h.lng) && (h.lat || h.lng)) (grid.get(cell(h.lat, h.lng)) ?? grid.set(cell(h.lat, h.lng), []).get(cell(h.lat, h.lng))!).push(h);
  const out: PastVisit[] = [];
  let run: typeof rows = [];
  const close = () => {
    const r = run;
    run = [];
    if (!r.length) return;
    const nights = new Map<string, { nights: Set<string>; near: number }>();
    for (const p of r) {
      // evenings, nights and early mornings: when people are at their hotel
      if (p.hour > 9 && p.hour < 19) continue;
      const night = isoDay(new Date(local(p.ms, p.lng).getTime() - 12 * 3600000));
      let best: { id: string; d: number } | null = null;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const h of grid.get(`${Math.floor(p.lat * 100) + i},${Math.floor(p.lng * 100) + j}`) ?? []) {
            const d = kmOf(p.lat, p.lng, h.lat, h.lng);
            if (d <= 0.2 && (!best || d < best.d)) best = { id: h.id, d };
          }
      if (!best) continue;
      const n = nights.get(best.id) ?? { nights: new Set<string>(), near: 0 };
      n.nights.add(night);
      n.near += 1;
      nights.set(best.id, n);
    }
    const mid = [...r].sort((a, b) => a.lat - b.lat)[r.length >> 1];
    out.push({
      id: `${r[0].c}|${r[0].day}`,
      country: r[0].c,
      from: r[0].day,
      to: r[r.length - 1].day,
      lat: mid.lat,
      lng: mid.lng,
      photos: r.length,
      hotelIds: [...nights.entries()].filter(([, n]) => n.near >= 2).sort((a, b) => b[1].nights.size - a[1].nights.size || b[1].near - a[1].near).slice(0, 6).map(([id]) => id),
    });
  };
  for (const r of rows) {
    if (r.c === home) {
      close();
      continue;
    }
    const last = run[run.length - 1];
    // a new country, or ten days without a photo: another trip
    if (last && (last.c !== r.c || r.ms - last.ms > 10 * DAY)) close();
    run.push(r);
  }
  close();
  // one stray photo is a wrong position or a plane window, not a visit (a real day trip has more)
  return { home, visits: out.filter((v) => v.photos >= 2) };
}

/** New trips with the ones kept before: the same trip found again (from other photos) is one trip, not two */
export function mergeVisits<T extends PastVisit & { stayed: string[] }>(kept: T[], fresh: T[]): T[] {
  const left = [...kept];
  const out = fresh.map((f) => {
    let v = f;
    for (let i = left.length - 1; i >= 0; i--) {
      const k = left[i];
      if (k.country !== v.country || k.from > v.to || k.to < v.from) continue;
      left.splice(i, 1);
      const from = k.from < v.from ? k.from : v.from;
      v = { ...v, id: `${v.country}|${from}`, from, to: k.to > v.to ? k.to : v.to, photos: Math.max(k.photos, v.photos), hotelIds: [...new Set([...v.hotelIds, ...k.hotelIds])], stayed: [...new Set([...v.stayed, ...k.stayed])] };
    }
    return v;
  });
  return [...out, ...left].sort((a, b) => b.from.localeCompare(a.from));
}
