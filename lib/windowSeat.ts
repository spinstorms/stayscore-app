/**
 * Which side of the plane to sit on (Oliver 25 Dec: "the side of the plane for sunset, or to see the things which are
 * really nice ... flying into Tokyo, knowing which side Mount Fuji would be on"). Works from the usual route, the time
 * and where the sun is, all on the phone. Airlines can fly another way on the day, so it says "usually".
 * Pure, so it can be tested (lib/__tests__/windowSeat.test.ts).
 */
export type Side = 'left' | 'right';
export interface WindowSight {
  /** 'shade': the side out of the sun, only when there is nothing better to say */
  kind: 'sunset' | 'sunrise' | 'sight' | 'shade';
  /** "Mount Fuji"; empty for the sun */
  name: string;
  side: Side;
  /** when to look (ms) */
  at: number;
  /** how far away, for a sight */
  km?: number;
}
export interface WindowPick {
  side: Side;
  /** what that side sees, in the order it comes past; never empty */
  see: WindowSight[];
  /** what the other side sees, when it is worth knowing */
  other: WindowSight[];
}
type LL = { lat: number; lng: number };
const R = Math.PI / 180;

// name, lat, lng, how far off it can be seen from cruising height (km), how special (1 to 3)
// prettier-ignore
const SIGHTS: [string, number, number, number, number][] = [
  ['Mount Fuji', 35.3606, 138.7274, 160, 3], ['Mount Everest', 27.9881, 86.925, 190, 3], ['Kilimanjaro', -3.0674, 37.3556, 170, 3],
  ['Mont Blanc', 45.8326, 6.8652, 130, 3], ['The Matterhorn', 45.9763, 7.6586, 110, 3], ['The Dolomites', 46.41, 11.84, 90, 2],
  ['Mount Etna', 37.751, 14.9934, 120, 3], ['Mount Vesuvius', 40.8219, 14.4265, 70, 2], ['The Grand Canyon', 36.1069, -112.1129, 90, 3],
  ['Mount Rainier', 46.8523, -121.7603, 150, 3], ['Mount Hood', 45.3735, -121.6959, 120, 2], ['Denali', 63.0692, -151.007, 170, 3],
  ['Mount Ararat', 39.7019, 44.2983, 140, 2], ['Mount Kenya', -0.1521, 37.3084, 120, 2], ['Mount Rinjani', -8.4113, 116.4573, 100, 2],
  ['Mount Agung', -8.3433, 115.5071, 90, 2], ['Mount Bromo', -7.9425, 112.953, 80, 2], ['Mount Teide', 28.2723, -16.6424, 130, 3],
  ['Table Mountain', -33.9628, 18.4098, 50, 3], ['Victoria Falls', -17.9243, 25.8572, 50, 3], ['Niagara Falls', 43.0799, -79.0747, 40, 2],
  ['The pyramids of Giza', 29.9792, 31.1342, 40, 3], ['The Great Barrier Reef', -16.75, 146.2, 70, 3], ['Uluru', -25.3444, 131.0369, 70, 3],
  ['Aoraki / Mount Cook', -43.595, 170.1418, 130, 3], ['Mount Taranaki', -39.2968, 174.0634, 120, 2], ['Mount Ruapehu', -39.2817, 175.5685, 110, 2],
  ['Machu Picchu', -13.1631, -72.545, 60, 2], ['Aconcagua', -32.6532, -70.0109, 150, 3], ['Cotopaxi', -0.684, -78.4367, 110, 2],
  ['Popocatépetl', 19.0225, -98.6278, 110, 2], ['Mount Shasta', 41.4092, -122.1949, 140, 2], ['Yosemite', 37.7456, -119.5936, 80, 2],
  ['Lake Tahoe', 39.0968, -120.0324, 70, 2], ['Monument Valley', 36.998, -110.0985, 60, 2], ['The Golden Gate Bridge', 37.8199, -122.4783, 25, 2],
  ['Manhattan', 40.758, -73.9855, 35, 3], ['Mauna Kea', 19.8207, -155.4681, 130, 3], ['Haleakalā', 20.7097, -156.2533, 90, 2],
  ['Bora Bora', -16.5004, -151.7415, 70, 3], ['The Maldives atolls', 4.0, 73.45, 80, 3], ['Santorini', 36.3932, 25.4615, 60, 3],
  ['Mount Olympus', 40.0859, 22.3583, 90, 2], ['The Norwegian fjords', 61.0, 6.8, 80, 2], ['The Lofoten Islands', 68.15, 13.6, 90, 3],
  ['The Lyngen Alps', 69.58, 20.21, 80, 2], ['Vatnajökull glacier', 64.4, -16.8, 120, 3], ['Greenland\'s ice and fjords', 61.2, -43.4, 200, 3],
  ['Snowdon', 53.0685, -4.0763, 60, 1], ['Ben Nevis', 56.7969, -5.0036, 60, 1], ['The Isle of Skye', 57.27, -6.215, 60, 2],
  ['The Giant\'s Causeway', 55.2408, -6.5116, 40, 1], ['The Pyrenees', 42.63, 0.66, 100, 2], ['The Rock of Gibraltar', 36.1441, -5.3424, 60, 2],
  ['The Strait of Gibraltar', 35.95, -5.6, 70, 2], ['The Atlas Mountains', 31.06, -7.915, 130, 2], ['Mount Elbrus', 43.3499, 42.4453, 150, 2],
  ['K2 and the Karakoram', 35.8825, 76.5133, 180, 3], ['Nanga Parbat', 35.2372, 74.5891, 170, 2], ['Annapurna', 28.5958, 83.8203, 170, 3],
  ['Palm Jumeirah and Dubai', 25.1124, 55.139, 35, 3], ['Krakatoa', -6.102, 105.423, 60, 2], ['Mount Kinabalu', 6.0747, 116.5587, 110, 2],
  ['Phang Nga Bay', 8.27, 98.5, 40, 2], ['Ha Long Bay', 20.91, 107.18, 50, 2], ['Mount Pinatubo', 15.1429, 120.3496, 70, 1], ['Mayon Volcano', 13.2548, 123.6861, 90, 2],
  ['Jeju\'s Hallasan', 33.3617, 126.5292, 70, 1], ['Sakurajima', 31.5858, 130.6572, 70, 2], ['The Sydney Harbour Bridge', -33.8523, 151.2108, 25, 3],
  ['Milford Sound', -44.6414, 167.8974, 70, 3], ['Rio\'s Sugarloaf Mountain', -22.9487, -43.1566, 30, 3], ['Iguazu Falls', -25.6953, -54.4367, 40, 3],
  ['Mount Pelée', 14.8092, -61.1653, 70, 1], ['The Pitons, Saint Lucia', 13.807, -61.067, 50, 2], ['The Blue Hole, Belize', 17.316, -87.5346, 40, 2],
  ['Crater Lake', 42.9446, -122.109, 70, 2], ['The Teton Range', 43.7412, -110.8024, 90, 2], ['Banff and Lake Louise', 51.4254, -116.1773, 90, 2],
];

/** Mountains planes fly round rather than over: where they really pass when the straight line runs close by. Flights
 * between Tokyo and the west go south of Mount Fuji, over the coast. */
const PASS: Record<string, [number, number]> = { 'Mount Fuji': [34.85, 138.75] };

/** the sun's height and compass direction (degrees), good to about a quarter of a degree */
export function sunAt(p: LL, ms: number): { alt: number; az: number } {
  const n = ms / 86400000 + 2440587.5 - 2451545;
  const L = (280.46 + 0.9856474 * n) * R;
  const g = (357.528 + 0.9856003 * n) * R;
  const lam = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  const e = (23.439 - 0.0000004 * n) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam));
  const dec = Math.asin(Math.sin(e) * Math.sin(lam));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const H = (gmst * 15 + p.lng) * R - ra;
  const la = p.lat * R;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return { alt: alt / R, az: (az / R + 360) % 360 };
}
const bearing = (a: LL, b: LL): number => {
  const y = Math.sin((b.lng - a.lng) * R) * Math.cos(b.lat * R);
  const x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lng - a.lng) * R);
  return (Math.atan2(y, x) / R + 360) % 360;
};
const km = (a: LL, b: LL): number => {
  const h = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lng - a.lng) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
};
/** -180 to 180: negative is out of the left windows */
const rel = (to: number, heading: number) => ((to - heading + 540) % 360) - 180;

/** Nothing special to look at: the side the sun is not on (Oliver 25 Dec: London to Bangkok overnight said "Add a
 * flight", because the sun comes up dead ahead and no famous mountain is close enough). Null when it is dark all the way. */
function shadeSide(steps: { p: LL; at: number; head: number }[]): WindowPick | null {
  const day = steps.map((x) => ({ at: x.at, sun: sunAt(x.p, x.at), head: x.head })).filter((x) => x.sun.alt > 2).map((x) => ({ at: x.at, alt: x.sun.alt, r: rel(x.sun.az, x.head) }));
  if (day.length < 5) return null;
  // through a side window the sun only gets in your eyes when it is off to that side and not high overhead
  const glare = day.filter((x) => x.alt < 65 && Math.abs(x.r) > 25 && Math.abs(x.r) < 155);
  const use = glare.length ? glare : day;
  const left = use.filter((x) => x.r < 0).length;
  const side: Side = left > use.length - left ? 'right' : 'left';
  const from = use.find((x) => (side === 'left' ? x.r >= 0 : x.r < 0)) ?? use[0];
  return { side, see: [{ kind: 'shade', name: '', side, at: from.at }], other: [] };
}

export function windowPick(posAt: (fraction: number) => LL, dep: number, arr: number, toCode?: string | null): WindowPick | null {
  const total = arr - dep;
  if (!(total > 25 * 60000) || total > 24 * 3600000) return null;
  // off the ground about 15 minutes after leaving the gate, down about 8 minutes before reaching the next one
  const up = dep + 15 * 60000;
  const down = arr - 8 * 60000;
  const N = Math.max(24, Math.min(420, Math.round((down - up) / 120000)));
  const steps: { p: LL; at: number; head: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const p = posAt(i / N);
    const q = i < N ? posAt((i + 1) / N) : posAt(1);
    const back = i === N ? posAt((N - 1) / N) : p;
    steps.push({ p, at: up + ((down - up) * i) / N, head: i < N ? bearing(p, q) : bearing(back, q) });
  }
  const found: (WindowSight & { score: number })[] = [];
  // the sun going down or coming up while you are in the air
  let last: number | null = null;
  for (const st of steps) {
    const s = sunAt(st.p, st.at);
    const alt = s.alt + 1.5; // from cruising height the horizon sits lower, so the sun sets a little later
    if (last != null && last > 0 !== alt > 0) {
      // dead ahead or behind at that moment: the low sun just before (or after) decides, when the plane turned a little
      const near = steps
        .filter((x) => Math.abs(x.at - st.at) < 100 * 60000)
        .map((x) => ({ at: x.at, sun: sunAt(x.p, x.at), head: x.head }))
        .map((x) => ({ at: x.at, alt: x.sun.alt, r: rel(x.sun.az, x.head) }))
        .filter((x) => x.alt > -4 && x.alt < 9 && Math.abs(x.r) > 25 && Math.abs(x.r) < 155)
        .sort((a, b) => Math.abs(a.at - st.at) - Math.abs(b.at - st.at))[0];
      if (near) found.push({ kind: alt > 0 ? 'sunrise' : 'sunset', name: '', side: near.r < 0 ? 'left' : 'right', at: near.at, score: 1.6 });
    }
    last = alt;
  }
  // the real route can be this far either side of the usual one, more on a long flight: closer sights could be on
  // either side, so they are left out rather than guessed
  let route = 0;
  for (let i = 1; i <= N; i++) route += km(steps[i - 1].p, steps[i].p);
  const unsure = Math.max(12, Math.min(50, route * 0.012));
  const [start, end] = [steps[0].p, steps[N].p];
  for (const [name, lat, lng, reach, special] of SIGHTS) {
    const here = { lat, lng };
    let best: { d: number; r: number; at: number; head: number } | null = null;
    for (const st of steps) {
      if (Math.abs(st.p.lat - lat) > reach / 100) continue;
      const d = km(st.p, here);
      const r = rel(bearing(st.p, here), st.head);
      if (d > reach || ((Math.abs(r) < 35 || Math.abs(r) > 145) && d > unsure)) continue;
      if (!best || d < best.d) best = { d, r, at: st.at, head: st.head };
    }
    // in the dark there is nothing to see
    if (!best || sunAt(here, best.at).alt < 1) continue;
    const pass = PASS[name];
    if (pass && best.d < 60 && Math.min(start.lat, end.lat) < 35.2) {
      const from = { lat: pass[0], lng: pass[1] };
      best = { ...best, d: km(from, here), r: rel(bearing(from, here), best.head) };
    } else if (best.d < unsure) continue;
    // a city or bridge beside an airport: the side depends on which way they land that day (a mountain stays put)
    if (reach <= 50 && Math.min(km(start, here), km(end, here)) < 60) continue;
    found.push({ kind: 'sight', name, side: best.r < 0 ? 'left' : 'right', at: best.at, km: Math.round(best.d), score: special * (1.15 - best.d / reach) });
  }
  // landing at Heathrow from the east, as most days: the city runs past the right-hand windows
  if ((toCode || '').toUpperCase() === 'LHR' && sunAt(steps[N].p, down).alt > 1) found.push({ kind: 'sight', name: 'Central London', side: 'right', at: down - 6 * 60000, score: 2 });
  if (!found.length) return shadeSide(steps);
  const sum = (side: Side) => found.filter((x) => x.side === side).reduce((s, x) => s + x.score, 0);
  const side: Side = sum('left') > sum('right') ? 'left' : 'right';
  const list = (sd: Side) =>
    found
      .filter((x) => x.side === sd)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .sort((a, b) => a.at - b.at)
      .map(({ score: _s, ...x }) => x);
  return { side, see: list(side), other: list(side === 'left' ? 'right' : 'left') };
}

/** The window letter on that side: A is always the left; the right depends on how wide the plane is. */
export function windowLetter(side: Side, aircraft?: string | null): string {
  if (side === 'left') return 'A';
  const a = (aircraft || '').toLowerCase();
  if (/7[4678]7|a33|a34|a35|a38|a300|a310|md-?11/.test(a)) return 'K';
  if (/a22|cs[13]00/.test(a)) return 'F';
  if (/e-?1[79]|erj|embraer|e1\d\d|atr|dash|crj|q400/.test(a)) return 'D';
  if (/7[35]7|a3[12]\d|a31[89]|a32/.test(a)) return 'F';
  return '';
}
/** the side a seat is on, when it is a window: "14A" left, "32K" right (null for a middle or aisle seat) */
export function seatSide(seat?: string | null, aircraft?: string | null): Side | null {
  const l = (seat || '').toUpperCase().match(/^\d{1,3}([A-Z])$/)?.[1];
  if (!l) return null;
  if (l === 'A') return 'left';
  return windowLetter('right', aircraft) === l || l === 'K' || l === 'L' ? 'right' : null;
}
