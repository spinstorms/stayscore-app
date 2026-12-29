/**
 * Plan it like Oliver (Dec 2026): "a week in Thailand in March" or "10 days Bali and Maldives" becomes a route made only
 * of hotels Oliver has stayed in and filmed himself (first-hand reviews with a video).
 *
 * The phone's AI (Apple Intelligence / Gemini Nano) only reads the sentence into places and a month. Everything else is
 * plain code over StayOdds' own data: which hotels, how many nights at each (2 to 4 a stop), the order (by geography),
 * the StayOdds score, and the reason each is in (Oliver's own verdict and standout lines). No figure comes from the AI;
 * the nights are read from the user's own words. Phones without the AI use plain word matching on the hotel list.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getHotelVideoUrl } from './api';
import { isBestInMonth } from './insights';
import { aiStatus, generate } from './onDeviceAI';
import { computeStayOdds, isFirstHandVerified, isVisitedProperty } from './scoring';
import { defaultStartDateForMonth, type TripPlanMeta } from './tripExport';
import type { Hotel } from './types';

export type TripAsk = {
  /** places as typed / read ("Bali", "Maldives"), in the order the user named them */
  places: string[];
  nights: number;
  /** 1-12 when the request names a month */
  month?: number;
  /** true when the nights came from the user's words, false when we picked a sensible default */
  nightsGiven: boolean;
};

export type PlanStop = {
  hotel: Hotel;
  nights: number;
  /** the place this stop answers ("Bali") */
  place: string;
  /** StayOdds score 0-100, null when not known */
  score: number | null;
  /** Oliver's own words: why it's in */
  why: string;
  /** the second line, if any (his verdict when the first was the standout) */
  verdict: string;
  videoUrl: string | null;
  /** at its best in the trip's month (from the climate rules), when a month is known */
  goodMonth: boolean | null;
  /** km from the previous stop, null for the first */
  kmFromPrev: number | null;
};

export type OliverPlan = {
  ask: TripAsk;
  stops: PlanStop[];
  totalNights: number;
  title: string;
  /** places asked for where Oliver hasn't stayed anywhere yet */
  missing: string[];
  usedAI: boolean;
  startDate?: string;
};

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
  august: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  'twenty one': 21, 'twenty-one': 21, couple: 2, few: 3,
};
/** a few everyday names that aren't the words on the hotel list */
const ALIASES: Record<string, string> = {
  uk: 'united kingdom', britain: 'united kingdom', 'great britain': 'united kingdom', usa: 'united states',
  america: 'united states', uae: 'united arab emirates', holland: 'netherlands', samui: 'koh samui', 'ko samui': 'koh samui',
};

export const norm = (s?: string | null) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const has = (text: string, words: string) => ` ${text} `.includes(` ${words} `);

/** Hotels Oliver stayed in and filmed himself: a first-hand review with a video. */
export function oliverHotels(hotels: Hotel[]): Hotel[] {
  return hotels.filter(
    (h) =>
      Boolean(h.videoId) &&
      isVisitedProperty(h) &&
      (h.visitedByUs === true || h.tier === 'first_hand_verified' || isFirstHandVerified(h)) &&
      Number.isFinite(h.lat) &&
      Number.isFinite(h.lng)
  );
}

/** The words a hotel can be found by: its country, region and each part of its location. */
function placeWords(h: Hotel): string[] {
  return [h.country, h.region, ...String(h.location || '').split(',')].map(norm).filter((x) => x.length > 2);
}

function hotelInPlace(h: Hotel, place: string): boolean {
  const p = norm(ALIASES[norm(place)] || place);
  if (!p) return false;
  return placeWords(h).some((w) => w === p || has(w, p)) || has(norm(h.name), p);
}

/** Nights from the user's own words: "a week" 7, "10 days" 9, "5 nights" 5, "two weeks" 14, "a weekend" 2. */
export function nightsFromWords(query: string): number | null {
  const q = ` ${norm(query).replace(/-/g, ' ')} `;
  const num = '(\\d{1,2}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|couple of|few)';
  const val = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUMBER_WORDS[w.replace(/ of$/, '')] ?? null);
  let m = q.match(new RegExp(` ${num} nights? `));
  if (m) return val(m[1]);
  m = q.match(new RegExp(` ${num} weeks? `));
  if (m) {
    const w = val(m[1]);
    return w ? w * 7 : null;
  }
  if (/ fortnight /.test(q)) return 14;
  m = q.match(new RegExp(` ${num} days? `));
  if (m) {
    const d = val(m[1]);
    return d ? Math.max(1, d - 1) : null;
  }
  if (/ long weekend /.test(q)) return 3;
  if (/ weekend /.test(q)) return 2;
  return null;
}

export function monthFromWords(query: string): number | undefined {
  const q = ` ${norm(query)} `;
  // the short forms only as their own word, and not "may" as in "I may go" when a longer month is there
  for (const [k, v] of Object.entries(MONTHS)) if (k.length > 3 && has(q.trim(), k)) return v;
  for (const [k, v] of Object.entries(MONTHS)) if (k.length <= 3 && k !== 'may' && has(q.trim(), k)) return v;
  if (/ in may /.test(q) || / may$/.test(q.trimEnd())) return 5;
  return undefined;
}

/** Plain-words reading: every place on Oliver's hotel list that the request names, in the order it names them. */
export function placesFromWords(query: string, list: Hotel[]): string[] {
  const q = norm(query);
  const names = new Set<string>();
  for (const h of list) for (const w of placeWords(h)) if (w.length > 3) names.add(w);
  for (const k of Object.keys(ALIASES)) names.add(k);
  const hits: { name: string; at: number }[] = [];
  for (const n of names) {
    const at = ` ${q} `.indexOf(` ${n} `);
    if (at >= 0) hits.push({ name: n, at });
  }
  // "koh samui" also contains "samui": keep the longer name only
  const kept = hits.filter((a) => !hits.some((b) => b !== a && b.name.length > a.name.length && b.name.includes(a.name)));
  const byAt = kept.sort((a, b) => a.at - b.at).map((x) => ALIASES[x.name] || x.name);
  return [...new Set(byAt)].filter((p) => list.some((h) => hotelInPlace(h, p)));
}

const pretty = (s: string) => s.replace(/\b([a-z])/g, (c) => c.toUpperCase());

/**
 * Reads the request. The phone's AI (when there is one) gives the places and the month; the nights always come from
 * the user's own words (or a sensible week when none are given), so no number is the AI's.
 */
export async function readTripAsk(query: string, hotels: Hotel[]): Promise<{ ask: TripAsk; usedAI: boolean }> {
  const list = oliverHotels(hotels);
  const plainPlaces = placesFromWords(query, list);
  const given = nightsFromWords(query);
  let places = plainPlaces;
  let month = monthFromWords(query);
  let usedAI = false;
  try {
    const s = await aiStatus();
    if (s.available) {
      const raw = await generate(
        [
          'Read a holiday request and reply with JSON only, no other text.',
          'Keys: places (array of the countries, islands, cities or regions named, in English, in the order named; never add a place that is not named),',
          'month (1-12 if a month is named, otherwise null).',
          'The request may be in any language; output English values.',
        ].join(' '),
        query.slice(0, 300),
        120,
        0.1
      );
      const m = raw.match(/\{[\s\S]*\}/);
      const j = m ? (JSON.parse(m[0]) as { places?: unknown; month?: unknown }) : null;
      const aiPlaces = Array.isArray(j?.places) ? (j!.places as unknown[]).map((p) => String(p || '').trim()).filter(Boolean) : [];
      // keep only places Oliver has a hotel in (or ones the plain words also found), so an odd answer can't empty the plan
      const usable = aiPlaces.filter((p) => list.some((h) => hotelInPlace(h, p)));
      if (usable.length) {
        places = [...new Set([...usable, ...plainPlaces.filter((p) => !usable.some((u) => norm(u) === norm(p) || norm(u).includes(norm(p))))])];
        usedAI = true;
      }
      const am = Number(j?.month);
      if (!month && am >= 1 && am <= 12 && Object.keys(MONTHS).some((k) => has(norm(query), k))) month = am;
    }
  } catch {
    // the plain reading stands
  }
  const nights = Math.max(1, Math.min(30, given ?? 7));
  return { ask: { places: places.map((p) => pretty(p)), nights, month, nightsGiven: given != null }, usedAI };
}

function km(a: Hotel, b: Hotel): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

function scoreOf(h: Hotel): number | null {
  const o = computeStayOdds(h);
  const v = o.overallIndex ?? o.greatStayOdds ?? o.ours100;
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null;
}

/** First sentence-ish of Oliver's line, kept readable on a card. */
function firstLine(s?: string | null, max = 160): string {
  const x = String(s || '').replace(/\s+/g, ' ').trim();
  if (!x) return '';
  const cut = x.match(/^(.{40,}?[.!?])(\s|$)/);
  const one = cut ? cut[1] : x;
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
}

/** Shortest open path through the stops (tries each start, nearest neighbour after), from `from` when given. */
function orderByGeography(stops: Hotel[], from?: Hotel): Hotel[] {
  if (stops.length < 2) return stops;
  const starts = from ? [stops.reduce((best, h) => (km(from, h) < km(from, best) ? h : best), stops[0])] : stops;
  let best: Hotel[] = stops;
  let bestLen = Infinity;
  for (const s of starts) {
    const path = [s];
    const left = stops.filter((h) => h !== s);
    while (left.length) {
      const last = path[path.length - 1];
      let i = 0;
      for (let j = 1; j < left.length; j++) if (km(last, left[j]) < km(last, left[i])) i = j;
      path.push(left.splice(i, 1)[0]);
    }
    let len = from ? km(from, path[0]) : 0;
    for (let i = 1; i < path.length; i++) len += km(path[i - 1], path[i]);
    if (len < bestLen) {
      bestLen = len;
      best = path;
    }
  }
  return best;
}

/** How many stops for these nights: about 3 nights each, never under 2 or over 4 when it can be helped. */
function stopCount(nights: number, available: number): number {
  if (nights <= 2) return 1;
  const lo = Math.ceil(nights / 4);
  const hi = Math.floor(nights / 2);
  const want = Math.min(hi, Math.max(lo, Math.round(nights / 3)));
  return Math.max(1, Math.min(want, available));
}

/** Splits the nights over the stops: as even as it goes, the extra nights to the best-scored stops. */
function splitNights(nights: number, scores: (number | null)[]): number[] {
  const n = scores.length;
  const base = Math.floor(nights / n);
  const out = scores.map(() => base);
  let extra = nights - base * n;
  const order = scores.map((s, i) => ({ s: s ?? 0, i })).sort((a, b) => b.s - a.s);
  for (let k = 0; extra > 0; k = (k + 1) % n, extra--) out[order[k].i]++;
  return out;
}

/** The route: only Oliver's first-hand hotels in the places asked for. */
export function buildOliverPlan(ask: TripAsk, hotels: Hotel[], usedAI = false): OliverPlan {
  const list = oliverHotels(hotels);
  const month = ask.month;
  // best first: StayOdds score, lifted a little when the month is a good one there
  const rank = (h: Hotel) => (scoreOf(h) ?? 0) + (month && isBestInMonth(h, month) ? 4 : 0);
  const byPlace = ask.places.map((p) => ({
    place: p,
    pool: list.filter((h) => hotelInPlace(h, p)).sort((a, b) => rank(b) - rank(a)),
  }));
  // a hotel in two named places ("Bali" and "Indonesia") counts once, for the first place
  const seen = new Set<string>();
  for (const g of byPlace) {
    g.pool = g.pool.filter((h) => !seen.has(h.id));
    g.pool.forEach((h) => seen.add(h.id));
  }
  const groups = byPlace.filter((g) => g.pool.length);
  const missing = byPlace.filter((g) => !g.pool.length).map((g) => g.place);
  const total = ask.nights;
  const title = makeTitle(ask);
  if (!groups.length) return { ask, stops: [], totalNights: 0, title, missing, usedAI };

  const available = groups.reduce((n, g) => n + g.pool.length, 0);
  const count = Math.max(Math.min(groups.length, total), stopCount(total, available));
  // each place gets one stop, the rest go where Oliver has most hotels still unused
  const per: number[] = groups.map(() => (count >= groups.length ? 1 : 0));
  for (let k = per.reduce((a, b) => a + b, 0); k < count; k++) {
    let best = -1;
    let bestRatio = -1;
    groups.forEach((g, i) => {
      if (per[i] >= g.pool.length) return;
      const ratio = (g.pool.length - per[i]) / (per[i] + 1);
      if (ratio > bestRatio) {
        bestRatio = ratio;
        best = i;
      }
    });
    if (best < 0) break;
    per[best]++;
  }

  const route: { hotel: Hotel; place: string }[] = [];
  groups.forEach((g, i) => {
    if (!per[i]) return;
    // the best hotels, spread out: a second stop in the same town only when there's nowhere else
    const picked: Hotel[] = [];
    for (const h of g.pool) if (picked.length < per[i] && !picked.some((p) => km(p, h) < 12)) picked.push(h);
    for (const h of g.pool) if (picked.length < per[i] && !picked.includes(h)) picked.push(h);
    const prev = route[route.length - 1]?.hotel;
    let path = orderByGeography(picked, prev);
    // the first place starts at its gateway: the end of the route with more hotels around it (Bangkok before Krabi)
    if (!prev && path.length > 1) {
      const around = (x: Hotel) => hotels.filter((o) => Number.isFinite(o.lat) && Math.abs(o.lat - x.lat) < 0.3 && Math.abs(o.lng - x.lng) < 0.3).length;
      if (around(path[path.length - 1]) > around(path[0])) path = [...path].reverse();
    }
    for (const h of path) route.push({ hotel: h, place: g.place });
  });

  const scores = route.map((r) => scoreOf(r.hotel));
  const nights = splitNights(total, scores);
  const stops: PlanStop[] = route.map((r, i) => {
    // house style: no em or en dashes on screen
    const noDash = (x: string) => x.replace(/\s*[\u2014\u2013]\s*/g, ', ');
    const standout = noDash(firstLine(r.hotel.standout));
    const verdict = noDash(firstLine(r.hotel.verdict));
    return {
      hotel: r.hotel,
      nights: nights[i],
      place: r.place,
      score: scores[i],
      why: standout || verdict,
      verdict: standout && verdict && verdict !== standout ? verdict : '',
      videoUrl: getHotelVideoUrl(r.hotel),
      goodMonth: month ? isBestInMonth(r.hotel, month) : null,
      kmFromPrev: i ? Math.round(km(route[i - 1].hotel, r.hotel)) : null,
    };
  });
  return {
    ask,
    stops,
    totalNights: nights.reduce((a, b) => a + b, 0),
    title,
    missing,
    usedAI,
    startDate: month ? defaultStartDateForMonth(month) : undefined,
  };
}

function makeTitle(ask: TripAsk): string {
  const where = ask.places.length <= 1 ? ask.places[0] || 'My trip' : `${ask.places.slice(0, -1).join(', ')} & ${ask.places[ask.places.length - 1]}`;
  return ask.month ? `${where} in ${MONTH_NAMES[ask.month - 1]}` : where;
}

export function monthName(m?: number): string {
  return m ? MONTH_NAMES[m - 1] : '';
}

/** One call: read the words, build the route. */
export async function planLikeOliver(query: string, hotels: Hotel[]): Promise<OliverPlan> {
  const { ask, usedAI } = await readTripAsk(query, hotels);
  return buildOliverPlan(ask, hotels, usedAI);
}

/** Example requests, built from where Oliver has really stayed (the countries with most of his filmed hotels). */
export function planSuggestions(hotels: Hotel[]): string[] {
  const counts = new Map<string, number>();
  for (const h of oliverHotels(hotels)) if (h.country) counts.set(h.country, (counts.get(h.country) || 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => (/^(United |Maldives$|Philippines$|Netherlands$|Bahamas$|Seychelles$|Czech Republic$|Dominican Republic$)/.test(c) ? `the ${c}` : c));
  const out: string[] = [];
  if (top[0]) out.push(`A week in ${top[0]} in March`);
  if (top[1] && top[2]) out.push(`10 days ${top[1]} and ${top[2]}`);
  if (top[3]) out.push(`5 nights in ${top[3]}`);
  if (top[4]) out.push(`Two weeks in ${top[4]}`);
  return out;
}

const META_KEY = 'stayodds_trip_plan_meta_v2';

/**
 * Saves the plan's start date, order and nights for a trip, the same shape the Trip Planner writes
 * (stayodds_trip_plan_meta_v2: { [tripId]: TripPlanMeta }). Merges into what's stored, never replaces other trips.
 */
export async function savePlanMeta(tripId: string, plan: OliverPlan): Promise<void> {
  const raw = await AsyncStorage.getItem(META_KEY).catch(() => null);
  let all: Record<string, TripPlanMeta> = {};
  try {
    const v = raw ? JSON.parse(raw) : {};
    if (v && typeof v === 'object') all = v;
  } catch {}
  const order = plan.stops.map((s) => s.hotel.id);
  const meta: TripPlanMeta = {
    ...(all[tripId] || { rateByHotel: {}, legsByPair: {} }),
    nightsByHotel: Object.fromEntries(plan.stops.map((s) => [s.hotel.id, s.nights])),
    rateByHotel: all[tripId]?.rateByHotel || {},
    order,
    legsByPair: all[tripId]?.legsByPair || {},
    ...(plan.startDate ? { startDate: plan.startDate } : {}),
  };
  all[tripId] = meta;
  await AsyncStorage.setItem(META_KEY, JSON.stringify(all)).catch(() => {});
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { noteLocalChange, notifyMetaChanged } = require('./sync') as typeof import('./sync');
    noteLocalChange();
    notifyMetaChanged();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { resyncWidgetsAndWatch } = require('./widgetSync') as typeof import('./widgetSync');
    resyncWidgetsAndWatch();
  } catch {}
}
