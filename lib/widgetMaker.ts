/**
 * N152 Make a widget (Oliver 16 Dec 2026: "create widgets based on the information in the app").
 *
 * Home Screen widgets can't run code they are sent (Apple and Google only let them draw with what the app ships), so
 * a made widget is a RECIPE: what it's about (a trip, a hotel or the shortlist), which blocks it shows and its look.
 * The phone's own AI (Apple Intelligence / Gemini Nano, free and private) turns a sentence into the recipe; phones
 * without it get the same recipe from simple word matching, and anyone can change it with taps.
 *
 * Every value comes from StayOdds data at sync time (resolveCustomWidgets, called from lib/widgetSync.ts): the AI
 * only chooses blocks, it never writes a number. The finished cards go to the widgets as snapshot.customWidgets and
 * the "My Widget" widget draws one (iPhone, iPad, Lock Screen, Android).
 */
import { widgetName } from './widgetName';
import { inTime, timeLength } from './countdown';
import { t } from './i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { generate, aiStatus } from './onDeviceAI';
import { nightsBetween } from './dates';
import { usualNight } from './usualPrice';
import { computeStayOdds } from './scoring';
import { distanceKm } from './nearby';
import { fmtRoadKm } from './units';
import { airportByCode, airportCountry, airportTimeZone } from './airports';
import type { Hotel } from './types';
import type { WidgetFlightSnapshot, WidgetTripSnapshot, WidgetHotelSnapshot, WidgetTripWeather, WidgetCompareSnapshot } from './widgetSync';
import type { WidgetPacking, WidgetPriceWatch } from './widgetExtras';

export const WIDGET_RECIPES_KEY = 'stayodds_widget_recipes_v1';

export type WidgetBlock = 'countdown' | 'score' | 'flight' | 'weather' | 'price' | 'packing' | 'checkin' | 'stops' | 'shortlist' | 'apart' | 'closest';
export type WidgetAccent = 'coral' | 'navy' | 'gold' | 'sea' | 'forest' | 'plum';
export type WidgetLook = 'photo' | 'dark' | 'light' | 'colour' | 'map';
/** how a widget's hotels look: big photo cards, or a list with small pictures (1.4.6 widgets draw the cards) */
export type WidgetHotelSize = 'big' | 'list';
export type WidgetSubject = { kind: 'trip'; tripId?: string } | { kind: 'hotel'; hotelId: string } | { kind: 'shortlist' } | { kind: 'compare' };

export interface WidgetRecipe {
  id: string;
  name: string;
  subject: WidgetSubject;
  /** in order; the first is the big one */
  blocks: WidgetBlock[];
  look: WidgetLook;
  accent: WidgetAccent;
  /** the hotels as big photo cards or a list; unset = big when the hotels are the first thing it shows */
  hotelSize?: WidgetHotelSize;
  /** whose photo is the background (any of the user's hotels); unset = the trip's first hotel */
  backgroundHotelId?: string;
  /** the photo of the place instead of a hotel's (N337) */
  backgroundPlace?: boolean;
  /** what the user asked for, kept so "make it darker" can change it */
  prompt?: string;
  created: number;
}

export const BLOCKS: { id: WidgetBlock; label: string; icon: string; words: RegExp }[] = [
  { id: 'countdown', label: 'Countdown', icon: 'hourglass-outline', words: /count ?down|days? (to|until|left)|how long|when do i (go|leave)|until/i },
  { id: 'flight', label: 'Next flight', icon: 'airplane-outline', words: /flight|fly|plane|gate|depart|take ?off|airport/i },
  { id: 'weather', label: 'Weather', icon: 'partly-sunny-outline', words: /weather|temperature|\bsun|\brain|forecast|\bhot\b|\bwarm/i },
  { id: 'score', label: 'StayOdds score', icon: 'star-outline', words: /score|odds|rating|rated|how good/i },
  { id: 'price', label: 'Price', icon: 'pricetag-outline', words: /price|\bcosts?\b|\brates?\b|cheap|\bdeals?\b|£|\$|€|money/i },
  { id: 'packing', label: 'Packing', icon: 'bag-check-outline', words: /pack|suitcase|luggage|list/i },
  { id: 'checkin', label: 'Check-in', icon: 'key-outline', words: /check.?in|arriv/i },
  { id: 'stops', label: 'Trip hotels', icon: 'bed-outline', words: /hotels on|each hotel|stops|itinerary|every hotel|all (the )?hotels|\b(trip|my|the) (hotel )?cards\b|\bthe hotels\b/i },
  { id: 'shortlist', label: 'Shortlist', icon: 'heart-outline', words: /shortlist|saved|favourite|favorite|wish ?list/i },
  { id: 'apart', label: 'How far apart', icon: 'swap-horizontal-outline', words: /how far|apart|distance|between them/i },
  { id: 'closest', label: 'Who is closest', icon: 'location-outline', words: /closest|nearest|closer|nearer/i },
];

export const ACCENTS: { id: WidgetAccent; colour: string }[] = [
  { id: 'coral', colour: '#FF8C5A' },
  { id: 'navy', colour: '#6B99FA' },
  { id: 'gold', colour: '#FFC45C' },
  { id: 'sea', colour: '#4DD9D9' },
  { id: 'forest', colour: '#73D980' },
  { id: 'plum', colour: '#DB8CFA' },
];

// ---------- saved recipes ----------

export async function loadRecipes(): Promise<WidgetRecipe[]> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_RECIPES_KEY);
    const list = raw ? (JSON.parse(raw) as WidgetRecipe[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** the newest first; the widgets get the change at once */
export async function saveRecipe(r: WidgetRecipe): Promise<void> {
  const list = (await loadRecipes()).filter((x) => x.id !== r.id);
  await AsyncStorage.setItem(WIDGET_RECIPES_KEY, JSON.stringify([r, ...list].slice(0, 20)));
  resync();
}

export async function deleteRecipe(id: string): Promise<void> {
  const list = (await loadRecipes()).filter((x) => x.id !== id);
  await AsyncStorage.setItem(WIDGET_RECIPES_KEY, JSON.stringify(list));
  resync();
}

function resync(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
  } catch {
    // the next sync picks it up
  }
}

export function newRecipeId(): string {
  return `w${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

// ---------- from a sentence ----------

export interface MakerContext {
  trips: { id: string; name: string; hotels: string[] }[];
  /** shortlist and trip hotels, best known first */
  hotels: { id: string; name: string }[];
}

const SUGGESTIONS = [
  'Countdown to my next trip with the weather there',
  'My next flight and the hotel I land at',
  'The price of my next stay and its score',
  'How much I have packed for my trip',
];
export function makerSuggestions(ctx: MakerContext): string[] {
  // a trip named after its flight goes where the flight lands: "London to Singapore" is a countdown to Singapore
  const first = ctx.trips[0]?.name.split(' to ').pop();
  const hotel = ctx.hotels[0]?.name;
  const out = [...SUGGESTIONS];
  if (first) out[0] = `Countdown to ${first} with the weather there`;
  if (hotel) out[2] = `${hotel}: price and score`;
  return out;
}

function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** the hotel or trip the sentence names, by its words (no AI) */
function findNamed(text: string, ctx: MakerContext): WidgetSubject | null {
  const t = ` ${norm(text)} `;
  let best: { s: WidgetSubject; score: number } | null = null;
  const consider = (s: WidgetSubject, name: string) => {
    const words = norm(name).split(' ').filter((w) => w.length > 2 && !['the', 'hotel', 'resort', 'and', 'spa', 'trip'].includes(w));
    if (!words.length) return;
    const hit = words.filter((w) => t.includes(` ${w} `)).length / words.length;
    if (hit >= 0.5 && (!best || hit > best.score)) best = { s, score: hit };
  };
  // by its whole name, or by where it goes: "Singapore" is New York to Singapore too
  for (const tr of ctx.trips) for (const name of new Set([tr.name, tr.name.split(' to ').pop() ?? ''])) consider({ kind: 'trip', tripId: tr.id }, name);
  for (const h of ctx.hotels) consider({ kind: 'hotel', hotelId: h.id }, h.name);
  return best ? (best as { s: WidgetSubject }).s : null;
}

/**
 * the look the words plainly ask for, or null. "Make it lighter" and "make it darker" were not known, so the phone's AI
 * guessed: lighter gave a map, darker did nothing (Oliver, 29 Dec 2026). "Remove the map" is not asking for one.
 */
export function lookAsked(text: string): WidgetLook | null {
  const t = text.toLowerCase().replace(/\b(no|not|without|remove|drop|hide|lose|except)( the| a| an| any)? (map|satellite|photo|picture|image)s?\b/g, ' ');
  if (/\b(dark(er|est|en)?|black(er)?|night|dim(mer)?)\b/.test(t)) return 'dark';
  if (/\b(light(er|est|en)?|white(r)?|clean(er)?|pale(r)?)\b/.test(t)) return 'light';
  if (/\b(map|satellite)\b/.test(t)) return 'map';
  if (/\b(colou?r(s|ful|ed)?|bright(er|en)?|vivid|bold(er)?)\b/.test(t)) return 'colour';
  return /photo|picture|image/.test(t) ? 'photo' : null;
}

/** a recipe from the words alone: phones without on-device AI, and a safety net when the AI answer doesn't parse */
export function plainRecipe(text: string, ctx: MakerContext, base?: WidgetRecipe | null): WidgetRecipe {
  const found = BLOCKS.filter((b) => b.words.test(text)).map((b) => b.id);
  const named = /background|backdrop|behind|photo of|picture of/i.test(text) && base ? null : findNamed(text, ctx);
  const subject: WidgetSubject =
    (/\bcompar|\bversus\b|\bvs\b|head.?to.?head/i.test(text) ? { kind: 'compare' } : null) ??
    named ??
    (found.includes('shortlist') ? { kind: 'shortlist' } : base?.subject ?? (ctx.trips.length ? { kind: 'trip' } : ctx.hotels[0] ? { kind: 'hotel', hotelId: ctx.hotels[0].id } : { kind: 'shortlist' }));
  let blocks = found.length ? (base && !/\b(only|just)\b/i.test(text) ? [...base.blocks, ...found.filter((b) => !base.blocks.includes(b))] : found) : base?.blocks ?? defaultBlocks(subject);
  // "make the hotels / cards bigger" on a widget without them: put the hotels in
  if (/\b(big|bigger|large|larger|huge)\b/i.test(text) && /hotel|card/i.test(text) && !blocks.some(isHotelsBlock)) blocks = [subject.kind === 'shortlist' ? 'shortlist' : 'stops', ...blocks];
  blocks = fitBlocks(subject, blocks, Boolean(base));
  const look: WidgetLook = lookAsked(text) ?? base?.look ?? (subject.kind === 'compare' ? 'map' : 'photo');
  const hotelSize: WidgetHotelSize | undefined = /\b(big|bigger|large|larger|huge|giant|full)\b/i.test(text) ? 'big' : /\b(small|smaller|compact|list|tiny)\b/i.test(text) ? 'list' : base?.hotelSize;
  const bgNamed = /background|backdrop|behind|photo of|picture of/i.test(text) ? findNamed(text, { trips: [], hotels: ctx.hotels }) : null;
  const backgroundHotelId = bgNamed?.kind === 'hotel' ? bgNamed.hotelId : base?.backgroundHotelId;
  const backgroundPlace = bgNamed ? undefined : /\b(photo|picture) of (the )?(place|city|country|beach|destination)\b/i.test(text) || base?.backgroundPlace || undefined;
  const accent = (ACCENTS.find((a) => new RegExp(`\\b${a.id}\\b`, 'i').test(text))?.id ??
    (/\b(orange|red)\b/i.test(text) ? 'coral' : /\b(blue)\b/i.test(text) ? 'navy' : /\b(yellow|amber)\b/i.test(text) ? 'gold' : /\b(green)\b/i.test(text) ? 'forest' : /\b(purple|pink)\b/i.test(text) ? 'plum' : /\b(teal|turquoise|aqua)\b/i.test(text) ? 'sea' : base?.accent ?? 'coral')) as WidgetAccent;
  return {
    id: base?.id ?? newRecipeId(),
    name: base?.name ?? nameFor(subject, ctx),
    subject,
    blocks,
    look,
    accent,
    hotelSize,
    backgroundHotelId,
    backgroundPlace,
    prompt: text,
    created: base?.created ?? Date.now(),
  };
}

export function defaultBlocks(s: WidgetSubject): WidgetBlock[] {
  if (s.kind === 'compare') return ['apart', 'closest', 'score'];
  if (s.kind === 'shortlist') return ['shortlist', 'score'];
  if (s.kind === 'hotel') return ['score', 'price', 'checkin'];
  return ['countdown', 'flight', 'weather', 'score'];
}

/**
 * keep what makes sense for the subject, no repeats, at most four. With keepEmpty an empty list stays empty: the
 * widget is just the photo and its name (Oliver 16 Dec: turning off the last block used to switch all the others on).
 */
export function fitBlocks(s: WidgetSubject, blocks: WidgetBlock[], keepEmpty = false): WidgetBlock[] {
  const pair = (b: WidgetBlock) => b === 'apart' || b === 'closest';
  const ok = (b: WidgetBlock) => (s.kind === 'compare' ? pair(b) || b === 'score' || b === 'price' || b === 'stops' : pair(b) ? false : s.kind === 'shortlist' ? ['shortlist', 'score', 'price'].includes(b) : s.kind === 'hotel' ? b !== 'stops' && b !== 'shortlist' && b !== 'packing' : b !== 'shortlist');
  const out = [...new Set(blocks)].filter(ok).slice(0, 4);
  return out.length || keepEmpty ? out : defaultBlocks(s);
}

/** the blocks that are the hotels themselves */
export function isHotelsBlock(b: WidgetBlock): boolean {
  return b === 'stops' || b === 'shortlist';
}

/**
 * big photo cards only when chosen; small photos are the default (Oliver 17 Dec: "I don't like how large the hotel image
 * is... the option of small or large"). 'list' draws the small photos on 1.4.7 widgets.
 */
export function hotelsAsCards(r: Pick<WidgetRecipe, 'blocks' | 'hotelSize'>): boolean {
  return r.hotelSize === 'big';
}

function nameFor(s: WidgetSubject, ctx: MakerContext): string {
  if (s.kind === 'compare') return 'Your comparison';
  if (s.kind === 'shortlist') return 'My shortlist';
  if (s.kind === 'hotel') return ctx.hotels.find((h) => h.id === s.hotelId)?.name ?? 'Hotel';
  return (s.tripId ? ctx.trips.find((t) => t.id === s.tripId)?.name : null) ?? 'Next trip';
}

/**
 * The phone's AI reads the sentence (and the widget being changed, for "make it darker") and answers with a recipe.
 * It only picks from the lists it is given; anything it gets wrong falls back to the words.
 */
export async function recipeFromText(text: string, ctx: MakerContext, base?: WidgetRecipe | null): Promise<{ recipe: WidgetRecipe; usedAI: boolean }> {
  const plain = plainRecipe(text, ctx, base);
  const s = await aiStatus().catch(() => null);
  if (!s?.available) return { recipe: plain, usedAI: false };
  const trips = ctx.trips.slice(0, 12).map((t, i) => `T${i + 1}: ${t.name}`).join('\n');
  const hotels = ctx.hotels.slice(0, 30).map((h, i) => `H${i + 1}: ${h.name}`).join('\n');
  const instructions =
    'You design a small phone widget for a hotel app. Reply with ONE line of JSON and nothing else, in this shape: ' +
    '{"subject":"T1"|"H3"|"next"|"shortlist"|"compare","blocks":["countdown"],"look":"photo","accent":"coral","hotels":"big","background":"H2","name":"short name"}. ' +
    'subject: a trip (T number), a hotel (H number), "next" for the next trip, "shortlist", or "compare" (the two hotels last compared). ' +
    'blocks, most important first, at most 4, only from: countdown (days to the trip or stay), flight (next flight), ' +
    'weather, score (StayOdds score), price (live price), packing, checkin, stops (the trip\'s hotels), shortlist (saved hotels), and for compare only: apart (how far apart the two hotels are), closest (which is closest to the airport). ' +
    'look: photo, map (a satellite map with the hotels on it), dark, light or colour (a bright background in the accent colour). accent: coral, navy, gold, sea, forest or plum. ' +
    'hotels: "big" (large photo cards, for "make the hotels/cards/photos bigger") or "list" (small photos, the usual). ' +
    'background: the hotel (H number) whose photo goes behind it, only if asked; leave it out otherwise. ' +
    'blocks may be [] for just the photo and the name. name: 1 to 3 words. ' +
    'Keep everything the request does not mention as it is now. Pick only what the request asks for. Never add anything else.';
  const prompt =
    (trips ? `Trips:\n${trips}\n` : 'No trips.\n') +
    (hotels ? `Hotels:\n${hotels}\n` : '') +
    (base ? `The widget now: ${JSON.stringify({ subject: subjectCode(base.subject, ctx), blocks: base.blocks, look: base.look, accent: base.accent, hotels: base.hotelSize ?? (hotelsAsCards(base) ? 'big' : 'list'), background: base.backgroundHotelId ? subjectCode({ kind: 'hotel', hotelId: base.backgroundHotelId }, ctx) : undefined, name: base.name })}\nChange it as asked.\n` : '') +
    `Request: ${text}`;
  try {
    const out = await generate(instructions, prompt, 160, 0.2);
    const m = out.match(/\{[\s\S]*\}/);
    if (!m) return { recipe: plain, usedAI: false };
    const j = JSON.parse(m[0]) as { subject?: string; blocks?: string[]; look?: string; accent?: string; name?: string; hotels?: string; background?: string };
    const subject = subjectFrom(String(j.subject ?? ''), ctx) ?? plain.subject;
    const aiAsked = (j.blocks ?? []).filter((b): b is WidgetBlock => BLOCKS.some((x) => x.id === b));
    // a new widget keeps what the words plainly ask for, even when the AI leaves it out ("countdown with the weather" came back without the weather, 16 Dec)
    const negated = /\b(no|not|without|remove|drop|hide|lose|except)\b/i.test(text);
    const wordsAsked = !base && !negated && aiAsked.length ? BLOCKS.filter((b) => b.words.test(text)).map((b) => b.id).filter((b) => !aiAsked.includes(b)) : [];
    const asked = [...aiAsked, ...wordsAsked];
    // [] is "just the photo" only when changing a widget that had blocks, or when the words asked for no blocks
    const blocks = Array.isArray(j.blocks) && j.blocks.length === 0 && base ? [] : fitBlocks(subject, asked.length ? asked : plain.blocks);
    // plain words win over the AI, and a change that says nothing about the look keeps it
    const look = lookAsked(text) ?? (base ? base.look : (['photo', 'map', 'dark', 'light', 'colour'] as const).find((l) => l === j.look)) ?? plain.look;
    const accent = ACCENTS.find((a) => a.id === j.accent)?.id ?? plain.accent;
    const hotelSize = j.hotels === 'big' || j.hotels === 'list' ? j.hotels : plain.hotelSize;
    const bg = j.background ? subjectFrom(String(j.background), ctx) : null;
    const backgroundHotelId = bg?.kind === 'hotel' ? bg.hotelId : plain.backgroundHotelId;
    const name = typeof j.name === 'string' && j.name.trim() && j.name.length <= 30 ? j.name.trim() : base?.name ?? nameFor(subject, ctx);
    return { recipe: { ...plain, subject, blocks, look, accent, hotelSize, backgroundHotelId, name }, usedAI: true };
  } catch {
    return { recipe: plain, usedAI: false };
  }
}

function subjectCode(s: WidgetSubject, ctx: MakerContext): string {
  if (s.kind === 'compare') return 'compare';
  if (s.kind === 'shortlist') return 'shortlist';
  if (s.kind === 'hotel') {
    const i = ctx.hotels.findIndex((h) => h.id === s.hotelId);
    return i >= 0 ? `H${i + 1}` : 'next';
  }
  const i = s.tripId ? ctx.trips.findIndex((t) => t.id === s.tripId) : -1;
  return i >= 0 ? `T${i + 1}` : 'next';
}

function subjectFrom(code: string, ctx: MakerContext): WidgetSubject | null {
  const c = code.trim().toUpperCase();
  if (c === 'COMPARE') return { kind: 'compare' };
  if (c === 'SHORTLIST') return { kind: 'shortlist' };
  if (c === 'NEXT') return { kind: 'trip' };
  const t = c.match(/^T(\d+)$/);
  if (t) {
    const trip = ctx.trips[parseInt(t[1], 10) - 1];
    return trip ? { kind: 'trip', tripId: trip.id } : null;
  }
  const h = c.match(/^H(\d+)$/);
  if (h) {
    const hotel = ctx.hotels[parseInt(h[1], 10) - 1];
    return hotel ? { kind: 'hotel', hotelId: hotel.id } : null;
  }
  return null;
}

// ---------- recipe to finished card (sync time) ----------

export interface CustomTile {
  label: string;
  value: string;
  symbol?: string;
  detail?: string;
  countdownMs?: number;
  airlineLogoKey?: string;
}
export interface CustomRow {
  /** for the in-app preview only (the widgets ignore it) */
  hotelId?: string;
  title: string;
  value: string;
  detail?: string;
  imageKey?: string;
  regionKey?: string;
  logoKey?: string;
}
/** a hotel on the map look, with its logo and score */
export interface CustomPin {
  id: string;
  name: string;
  logoKey?: string;
  score?: number;
  lat: number;
  lng: number;
}
/** the same fields as WidgetCustom in targets/widgets/StayOddsSnapshot.swift */
export interface WidgetCustom {
  id: string;
  name: string;
  title: string;
  subtitle?: string;
  imageKey?: string;
  regionKey?: string;
  logoKey?: string;
  accent?: WidgetAccent;
  look?: WidgetLook;
  /** 'cards': the hotels as big photo cards, on every size (1.4.6 widgets; older ones show the list on Large) */
  rowStyle?: 'cards' | 'list';
  /** the hotels are block number 1: on the watch the first hotel is the big one (1.8.14) */
  rowsFirst?: boolean;
  /** the hotels were picked after the big one: how many of `tiles` come before them (the watch, 1.8.18) */
  rowsAt?: number;
  /** what was picked, so the iPhone can tell a changed widget from new numbers in an old one and wake the watch (1.8.18) */
  picks?: string;
  hero?: CustomTile;
  tiles: CustomTile[];
  rows?: CustomRow[];
  /** 1.6.6 the map look: the hotels on a satellite map */
  pins?: CustomPin[];
  deepLink?: string;
  relevance?: number;
  /** for the in-app preview only: whose photo is behind it */
  photoHotelId?: string;
}

export interface ResolveData {
  trips: WidgetTripSnapshot[];
  shortlist: WidgetHotelSnapshot[];
  /** the two hotels last compared */
  compare?: WidgetCompareSnapshot | null;
  legsByTrip: Record<string, WidgetFlightSnapshot[]>;
  weatherByTrip: Record<string, WidgetTripWeather | null>;
  packingByTrip: Record<string, WidgetPacking | null>;
  priceWatches: WidgetPriceWatch[];
  hotelsById: Map<string, Hotel>;
  /** a hotel's picture and logo keys (lib/widgetSync.ts) */
  visual: (h: Hotel) => { imageKey?: string; regionKey?: string; logoKey?: string };
  /** the last place StayOdds saw the phone, for the drive to the airport (null without location) */
  here?: { lat: number; lng: number } | null;
  /** real drive minutes to each departure airport (Apple Maps on iPhone, OSRM on Android), by airport code */
  driveMin?: Record<string, number>;
}

/**
 * When to leave for the trip's first flight (Oliver 17 Dec 2026: "Trip starts 3 hr" counted to midnight, not to when
 * you actually travel). Be at the airport 3 h before a long-haul flight (6 h+), 1 h 30 before a domestic one and 2 h
 * before the rest, as airlines advise; then the drive from the phone's last known place: road distance about 1.3x the
 * straight line at 45 km/h plus 10 min, rounded up to 5 min. No drive when the phone is over 250 km away (not leaving
 * from there yet) or already at the airport.
 */
export function airportLeaveBy(
  leg: WidgetFlightSnapshot,
  here?: { lat: number; lng: number } | null,
  realDriveMin?: number
): { leaveMs: number; atAirportMs: number; bufferMin: number; driveMin: number | null } | null {
  const dep = leg.departureEpochMs;
  if (!dep) return null;
  const hm = /(\d+)\s*h/i.exec(leg.duration ?? '');
  const hours = hm ? Number(hm[1]) : leg.arrivalEpochMs ? (leg.arrivalEpochMs - dep) / 3600000 : 0;
  const fromC = airportCountry(leg.fromCode);
  const toC = airportCountry(leg.toCode);
  const bufferMin = hours >= 6 ? 180 : fromC && toC && fromC === toC ? 90 : 120;
  const atAirportMs = dep - bufferMin * 60000;
  let driveMin: number | null = null;
  const ap = airportByCode(leg.fromCode);
  // the route's own time (Apple Maps / OSRM) plus 10 min to park or drop off, rounded up to 5 min
  if (realDriveMin && realDriveMin > 0) driveMin = Math.ceil((realDriveMin + 10) / 5) * 5;
  else if (here && ap) {
    const R = 6371;
    const dLat = ((ap.lat - here.lat) * Math.PI) / 180;
    const dLng = ((ap.lng - here.lng) * Math.PI) / 180;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos((here.lat * Math.PI) / 180) * Math.cos((ap.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    const km = 2 * R * Math.asin(Math.sqrt(x));
    if (km <= 3) driveMin = 0;
    else if (km <= 250) driveMin = Math.ceil(((km * 1.3) / 45) * 60 / 5) * 5 + 10;
  }
  return { leaveMs: atAirportMs - (driveMin ?? 0) * 60000, atAirportMs, bufferMin, driveMin };
}

function clockAt(ms: number, airportCode?: string): string {
  try {
    const tz = airportTimeZone(airportCode) ?? undefined;
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(new Date(ms));
  } catch {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

function driveWords(min: number): string {
  if (min < 60) return `${min} min drive`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} hr ${m} min drive` : `${h} hr drive`;
}

const DAY = 86400000;
/** calendar days, the count every screen uses (lib/countdown) */
const calDays = (from: number, to: number) => Math.round((new Date(to).setHours(0, 0, 0, 0) - new Date(from).setHours(0, 0, 0, 0)) / DAY);

function isoDay(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function localMidnight(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1).getTime();
}

function shortDate(iso: string): string {
  const d = new Date(localMidnight(iso));
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function money(symbol: string, v: number): string {
  return `${symbol}${Math.round(v).toLocaleString('en-GB')}`;
}

/** WMO weather code to words and an SF Symbol (the same groups as the widgets' WxLook) */
export function wxLook(code: number): { words: string; symbol: string } {
  if (code === 0) return { words: 'Sunny', symbol: 'sun.max.fill' };
  if (code <= 2) return { words: 'Mostly sunny', symbol: 'cloud.sun.fill' };
  if (code === 3) return { words: 'Cloudy', symbol: 'cloud.fill' };
  if (code <= 48) return { words: 'Fog', symbol: 'cloud.fog.fill' };
  if (code <= 57) return { words: 'Drizzle', symbol: 'cloud.drizzle.fill' };
  if (code <= 67) return { words: 'Rain', symbol: 'cloud.rain.fill' };
  if (code <= 77) return { words: 'Snow', symbol: 'cloud.snow.fill' };
  if (code <= 82) return { words: 'Showers', symbol: 'cloud.heavyrain.fill' };
  if (code <= 86) return { words: 'Snow showers', symbol: 'cloud.snow.fill' };
  return { words: 'Storms', symbol: 'cloud.bolt.rain.fill' };
}

function tripWindow(t: WidgetTripSnapshot): { start: number | null; end: number | null } {
  const stops = t.stops.filter((s) => s.checkInISO);
  if (!stops.length) return { start: null, end: null };
  const start = Math.min(...stops.map((s) => localMidnight(s.checkInISO!)));
  const end = Math.max(...stops.map((s) => localMidnight(s.checkInISO!) + (s.nights || 0) * DAY));
  return { start, end };
}

function weatherTile(wx: WidgetTripWeather | null | undefined, hotelId?: string): CustomTile | null {
  if (!wx?.stops?.length) return null;
  const today = isoDay(Date.now());
  const stop = (hotelId && wx.stops.find((s) => s.id === hotelId)) || wx.stops.find((s) => s.checkOut >= today) || wx.stops[0];
  const day = stop.days.find((d) => d.date === today) ?? stop.days[0];
  if (!day) return null;
  const f = Boolean(wx.fahrenheit);
  const temp = Math.round(f ? day.hi * 9 / 5 + 32 : day.hi);
  const look = wxLook(day.code);
  return { label: day.date === today ? `Weather in ${stop.place}` : `${stop.place} on ${shortDate(day.date).split(' ').slice(0, 1).join('')}`, value: `${temp}° ${look.words}`, symbol: look.symbol, detail: day.usual ? 'Usual for the time of year' : day.rain >= 30 ? `${day.rain}% chance of rain` : undefined };
}

function flightTile(legs: WidgetFlightSnapshot[] | undefined, asHero: boolean): CustomTile | null {
  const now = Date.now();
  const next = (legs ?? []).find((l) => (l.mode ?? 'flight') === 'flight' && (l.arrivalEpochMs ?? (l.departureEpochMs ?? 0) + 3 * 3600000) > now);
  if (!next) return null;
  // on the flight: "Next flight" made no sense there (Oliver, 29 Dec 2026), so it counts down to the landing
  if (next.departureEpochMs && next.departureEpochMs <= now) {
    const lands = next.arriveLocal?.split(' ')[0];
    const up = (require('./planePosition') as typeof import('./planePosition')).planeSays(next.flightCode, next.departureEpochMs, now) === 'up';
    return {
      // "In the air" only when somebody heard it there, as on the Lock Screen card
      label: asHero && next.arrivalEpochMs ? (up ? 'Lands in' : 'Due to land in') : up ? 'In the air' : 'Due to land',
      value: asHero || !lands ? next.flightCode : `${next.flightCode} · ${lands}`,
      symbol: 'airplane',
      detail: [asHero && next.arrivalEpochMs ? next.flightCode : null, next.route, asHero ? lands : null].filter(Boolean).join(' · ') || undefined,
      countdownMs: asHero ? next.arrivalEpochMs : undefined,
      airlineLogoKey: next.airlineLogoKey,
    };
  }
  const when = next.dateLabel && next.departTime ? `${next.dateLabel} · ${next.departTime}` : next.departTime ?? next.dateLabel;
  return {
    label: 'Next flight',
    value: asHero && next.departureEpochMs ? next.flightCode : [next.flightCode, next.departTime].filter(Boolean).join(' · '),
    symbol: 'airplane.departure',
    detail: [next.route, asHero ? when : null].filter(Boolean).join(' · ') || undefined,
    countdownMs: asHero && next.departureEpochMs && next.departureEpochMs > now ? next.departureEpochMs : undefined,
    airlineLogoKey: next.airlineLogoKey,
  };
}

/** "Vana Belle, a Luxury Collection Resort, Koh Samui" reads "Vana Belle" */
const shortHotelName = (n: string): string => widgetName(n);

function priceTile(watches: WidgetPriceWatch[], hotelIds: string[]): CustomTile | null {
  const w = watches.find((p) => hotelIds.includes(p.hotelId));
  if (!w) return null;
  const diff = (w.dropFrom ?? w.startTotal) - w.total;
  return {
    label: w.booked ? 'Price today' : 'Best price',
    value: money(w.symbol, w.total),
    symbol: 'tag.fill',
    detail: diff > 0 ? `${money(w.symbol, diff)} ${w.booked ? 'less than you paid' : 'down'}` : w.hotelName.split(',')[0],
  };
}

/** One hotel's price: today's for the stay being tracked, else what a night usually costs. The label and the line under
 *  it say which (Oliver, 28 Dec 2026), and a tap opens Prices with the same words (components/PriceNowBox.tsx). */
function hotelPriceTile(watches: WidgetPriceWatch[], id: string): { tile: CustomTile; when: string } | null {
  const w = watches.find((p) => p.hotelId === id && !p.suggest);
  if (w) {
    const nights = nightsBetween(w.checkIn, w.checkOut);
    const diff = (w.dropFrom ?? w.startTotal) - w.total;
    return {
      tile: { label: 'Price today', value: money(w.symbol, w.total), symbol: 'tag.fill', detail: `${nights} ${nights === 1 ? 'night' : 'nights'}${diff > 0 ? `, ${money(w.symbol, diff)} down` : ''}` },
      when: `${w.checkIn}_${w.checkOut}`,
    };
  }
  const usual = usualNight(id);
  return usual ? { tile: { label: 'Usual price', value: usual, symbol: 'tag.fill', detail: 'A night' }, when: 'prices' } : null;
}

/** Every saved recipe as a finished card, filled from today's data. Blocks with nothing to show are left out. */
export function resolveCustomWidgets(recipes: WidgetRecipe[], d: ResolveData): WidgetCustom[] {
  const now = Date.now();
  const out: WidgetCustom[] = [];
  for (const r of recipes) {
    try {
      const tiles: CustomTile[] = [];
      let rows: CustomRow[] | undefined;
      let rowsAt = 0;
      let onMap: { id: string; name: string; logoKey?: string; stayOdds?: number | null; lat?: number; lng?: number }[] = [];
      let relevance = 10;
      const base: Omit<WidgetCustom, 'tiles'> = { id: r.id, name: r.name, title: r.name, accent: r.accent, look: r.look, rowStyle: hotelsAsCards(r) ? 'cards' : 'list', picks: [...r.blocks, r.backgroundPlace ? 'place' : r.backgroundHotelId ?? ''].join(' ') };

      if (r.subject.kind === 'trip') {
        const tripId = r.subject.tripId;
        const own = tripId ? d.trips.find((x) => x.id === tripId) : undefined;
        // the next trip is one with something still ahead: a trip that was only a flight, already landed, said "Nothing yet"
        const ahead = (x: WidgetTripSnapshot) => (tripWindow(x).end ?? 0) > now || (d.legsByTrip[x.id] ?? []).some((l) => Math.max(l.departureEpochMs ?? 0, l.arrivalEpochMs ?? 0) > now);
        const t = own ?? d.trips.find(ahead) ?? d.trips[0];
        if (!t) {
          out.push({ ...base, title: 'StayOdds', subtitle: 'Add a trip in StayOdds', hero: { label: 'Add one in StayOdds', value: 'No trip yet', symbol: 'suitcase' }, tiles: [], deepLink: 'stayodds://trips' });
          continue;
        }
        const first = t.stops[0];
        onMap = t.stops;
        const { start, end } = tripWindow(t);
        // a widget that follows the next trip (or whose trip has gone, like the demo trip) takes that trip's name: it said
        // "Grand Asia & Maldives" over Moxy Tromsø because the name was saved when the demo trip was next
        base.title = own ? r.name || t.name : t.name;
        base.subtitle = [t.startLabel, t.stops.length ? `${t.stopCount} hotel${t.stopCount === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ') || undefined;
        base.imageKey = first?.imageKey ?? t.imageKey;
        base.photoHotelId = first?.id;
        base.regionKey = first?.regionKey ?? t.regionKey;
        base.logoKey = t.stops.length === 1 ? first?.logoKey : undefined;
        base.deepLink = t.deepLink;
        if (start && start - now < 2 * DAY && (end ?? 0) > now) relevance = 80;
        else if (start && start <= now && (end ?? 0) > now) relevance = 50;
        for (const b of r.blocks) {
          const hero = tiles.length === 0;
          if (b === 'countdown') {
            // the trip's first flight, if it leaves around the start: count to when you need to set off for it
            const firstFlight = (d.legsByTrip[t.id] ?? []).find(
              (l) => (l.mode ?? 'flight') === 'flight' && (l.departureEpochMs ?? 0) > now && (!start || (l.departureEpochMs ?? 0) < start + 2 * DAY)
            );
            const leave = firstFlight ? airportLeaveBy(firstFlight, d.here, firstFlight.fromCode ? d.driveMin?.[firstFlight.fromCode] : undefined) : null;
            if (firstFlight && leave && leave.leaveMs > now) {
              const atAirport = `${firstFlight.fromCode ?? 'Airport'} by ${clockAt(leave.atAirportMs, firstFlight.fromCode)}`;
              tiles.push({
                label: leave.driveMin ? 'Leave for the airport' : 'Be at the airport',
                value: leave.leaveMs - now > 36 * 3600000 ? `${calDays(now, leave.leaveMs)} days` : clockAt(leave.leaveMs, firstFlight.fromCode),
                symbol: leave.driveMin ? 'car.fill' : 'airplane.departure',
                countdownMs: leave.leaveMs,
                detail: [leave.driveMin ? atAirport : `${firstFlight.flightCode} · ${firstFlight.departTime ?? ''}`.trim(), leave.driveMin ? driveWords(leave.driveMin) : null].filter(Boolean).join(' · '),
              });
              if (leave.leaveMs - now < 8 * 3600000) relevance = 100;
            } else if (firstFlight && firstFlight.departureEpochMs && firstFlight.departureEpochMs > now) {
              // past the time to leave: count to take-off instead
              tiles.push({ label: 'Flight leaves', value: firstFlight.flightCode, symbol: 'airplane.departure', countdownMs: firstFlight.departureEpochMs, detail: [firstFlight.route, firstFlight.departTime].filter(Boolean).join(' · ') });
              relevance = 100;
            } else if (start && start > now) tiles.push({ label: 'Trip starts', value: `${calDays(now, start)} days`, symbol: 'airplane.departure', countdownMs: start, detail: shortDate(isoDay(start)) });
            else if (start && end && end > now) {
              const day = Math.floor((now - start) / DAY) + 1;
              const total = Math.round((end - start) / DAY);
              tiles.push({ label: 'On your trip', value: `Day ${day} of ${total}`, symbol: 'sun.horizon.fill' });
            }
          } else if (b === 'flight') {
            const ft = flightTile(d.legsByTrip[t.id], hero);
            if (ft) {
              tiles.push(ft);
              if (ft.countdownMs && ft.countdownMs - now < 8 * 3600000) relevance = 100;
            }
          } else if (b === 'weather') {
            const wt = weatherTile(d.weatherByTrip[t.id]);
            if (wt) tiles.push(wt);
          } else if (b === 'score') {
            const best = [...t.stops].filter((s) => s.stayOdds != null).sort((a, c) => (c.stayOdds ?? 0) - (a.stayOdds ?? 0))[0];
            const v = t.tripScore ?? best?.stayOdds;
            if (v != null) tiles.push({ label: t.stops.length > 1 ? 'Trip StayOdds' : 'StayOdds', value: `${v}%`, symbol: 'star.fill', detail: t.stops.length > 1 ? best?.name : undefined });
          } else if (b === 'price') {
            const pt = priceTile(d.priceWatches, t.stops.map((s) => s.id));
            if (pt) tiles.push(pt);
          } else if (b === 'packing') {
            const p = d.packingByTrip[t.id];
            if (p && p.total > 0) tiles.push({ label: 'Packed', value: `${p.done} of ${p.total}`, symbol: 'bag.fill', detail: p.done >= p.total ? 'All packed' : `${p.total - p.done} to go` });
          } else if (b === 'checkin') {
            const today = isoDay(now);
            const s = t.stops.find((x) => x.checkInISO && x.checkInISO >= today);
            if (s?.checkInISO) tiles.push({ label: 'Next check-in', value: shortDate(s.checkInISO), symbol: 'key.fill', detail: s.name, countdownMs: hero ? localMidnight(s.checkInISO) + 15 * 3600000 : undefined });
          } else if (b === 'stops') {
            rowsAt = tiles.length;
            rows = t.stops.slice(0, 4).map((s) => ({
              hotelId: s.id,
              title: s.name,
              value: s.stayOdds != null ? `${s.stayOdds}%` : '',
              detail: [s.checkInLabel, s.nights ? `${s.nights} night${s.nights === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ') || s.location,
              imageKey: s.imageKey,
              regionKey: s.regionKey,
              logoKey: s.logoKey,
            }));
          }
        }
      } else if (r.subject.kind === 'hotel') {
        const hid = r.subject.hotelId;
        const h = d.hotelsById.get(hid);
        if (!h) continue;
        const v = d.visual(h);
        onMap = [{ id: h.id, name: h.name, logoKey: v.logoKey, stayOdds: computeStayOdds(h).greatStayOdds, lat: h.lat, lng: h.lng }];
        base.title = r.name || h.name;
        base.subtitle = [h.location, h.country].filter(Boolean).join(', ');
        base.imageKey = v.imageKey;
        base.regionKey = v.regionKey;
        base.logoKey = v.logoKey;
        base.photoHotelId = h.id;
        base.deepLink = `stayodds://hotel/${encodeURIComponent(h.id)}`;
        const trip = d.trips.find((t) => t.stops.some((s) => s.id === hid));
        const stop = trip?.stops.find((s) => s.id === hid);
        for (const b of r.blocks) {
          const hero = tiles.length === 0;
          if (b === 'score') {
            const s = computeStayOdds(h).greatStayOdds;
            if (typeof s === 'number') tiles.push({ label: 'StayOdds', value: `${Math.round(s)}%`, symbol: 'star.fill', detail: 'Chance of a great stay' });
          } else if (b === 'price') {
            const pt = hotelPriceTile(d.priceWatches, hid);
            if (pt) {
              tiles.push(pt.tile);
              base.deepLink = `stayodds://hotel/${encodeURIComponent(h.id)}?when=${pt.when}&from=widget`;
            }
          } else if ((b === 'countdown' || b === 'checkin') && stop?.checkInISO) {
            const at = localMidnight(stop.checkInISO) + 15 * 3600000;
            if (at > now) {
              tiles.push({ label: 'Check in', value: shortDate(stop.checkInISO), symbol: 'key.fill', detail: stop.nights ? `${stop.nights} night${stop.nights === 1 ? '' : 's'}` : undefined, countdownMs: hero || b === 'countdown' ? at : undefined });
              if (at - now < 2 * DAY) relevance = 80;
            }
          } else if (b === 'weather' && trip) {
            const wt = weatherTile(d.weatherByTrip[trip.id], hid);
            if (wt) tiles.push(wt);
          } else if (b === 'flight' && trip) {
            const ft = flightTile(d.legsByTrip[trip.id], hero);
            if (ft) tiles.push(ft);
          }
        }
      } else if (r.subject.kind === 'compare') {
        const pair = d.compare;
        if (!pair) {
          out.push({ ...base, look: r.look === 'map' ? 'dark' : r.look, title: r.name, subtitle: 'Compare two hotels in StayOdds', tiles: [{ label: 'Compare', value: 'Pick two hotels', symbol: 'arrow.left.arrow.right' }], deepLink: 'stayodds://compare' });
          continue;
        }
        const { a, b: other } = pair;
        const best = (a.stayOdds ?? 0) === (other.stayOdds ?? 0) ? null : (a.stayOdds ?? 0) > (other.stayOdds ?? 0) ? a : other;
        onMap = [a, other];
        base.title = r.name && r.name !== 'Your comparison' ? r.name : `${shortHotelName(a.name)} or ${shortHotelName(other.name)}`;
        const lead = best ?? a;
        base.imageKey = lead.imageKey;
        base.regionKey = lead.regionKey;
        base.photoHotelId = lead.id;
        base.deepLink = 'stayodds://compare';
        for (const b of r.blocks) {
          if (b === 'apart' && a.lat != null && a.lng != null && other.lat != null && other.lng != null) {
            tiles.push({ label: 'Apart', value: fmtRoadKm(distanceKm({ lat: a.lat, lng: a.lng }, { lat: other.lat, lng: other.lng })), symbol: 'arrow.left.arrow.right' });
          } else if (b === 'closest' && pair.closest) {
            const c = pair.closest;
            tiles.push({ label: c.label, value: shortHotelName((c.id === a.id ? a : other).name), symbol: 'airplane', detail: c.detail });
          } else if (b === 'score') {
            const pts = Math.abs((a.stayOdds ?? 0) - (other.stayOdds ?? 0));
            if (best) tiles.push({ label: 'StayOdds winner', value: shortHotelName(best.name), symbol: 'star.fill', detail: `${best.stayOdds}%, ${pts} ${pts === 1 ? 'point' : 'points'} ahead` });
            else if (a.stayOdds != null) tiles.push({ label: 'StayOdds', value: `Both ${a.stayOdds}%`, symbol: 'star.fill', detail: 'Level' });
          } else if (b === 'price') {
            const pt = priceTile(d.priceWatches, [a.id, other.id]);
            if (pt) tiles.push(pt);
          } else if (b === 'stops') {
            rowsAt = tiles.length;
            rows = [a, other].map((h) => ({ hotelId: h.id, title: h.name, value: h.stayOdds != null ? `${h.stayOdds}%` : '', detail: [h.location, h.country].filter(Boolean).join(', '), imageKey: h.imageKey, regionKey: h.regionKey, logoKey: h.logoKey }));
          }
        }
      } else {
        base.title = r.name || 'My shortlist';
        const list = d.shortlist.slice(0, 4);
        onMap = list;
        base.subtitle = `${d.shortlist.length} saved hotel${d.shortlist.length === 1 ? '' : 's'}`;
        base.imageKey = list[0]?.imageKey;
        base.photoHotelId = list[0]?.id;
        base.regionKey = list[0]?.regionKey;
        base.deepLink = 'stayodds://compare';
        for (const b of r.blocks) {
          if (b === 'score' && list[0]) tiles.push({ label: 'Top pick', value: list[0].stayOdds != null ? `${list[0].stayOdds}%` : list[0].name, symbol: 'star.fill', detail: list[0].name });
          else if (b === 'price') {
            const pt = priceTile(d.priceWatches, d.shortlist.map((h) => h.id));
            if (pt) tiles.push(pt);
          } else if (b === 'shortlist') {
            rowsAt = tiles.length;
            rows = list.map((h) => ({ hotelId: h.id, title: h.name, value: h.stayOdds != null ? `${h.stayOdds}%` : '', detail: [h.location, h.country].filter(Boolean).join(', '), imageKey: h.imageKey, regionKey: h.regionKey, logoKey: h.logoKey }));
          }
        }
      }
      // the map look: every hotel with a position, on a satellite map; the photo look when none has one
      let pins: CustomPin[] | undefined;
      if (r.look === 'map') {
        const seen = new Set<string>();
        pins = onMap
          .filter((h) => typeof h.lat === 'number' && typeof h.lng === 'number' && (h.lat || h.lng) && !seen.has(h.id) && Boolean(seen.add(h.id)))
          .slice(0, 6)
          .map((h) => ({ id: h.id, name: shortHotelName(h.name), logoKey: h.logoKey, score: h.stayOdds != null ? Math.round(h.stayOdds) : undefined, lat: h.lat!, lng: h.lng! }));
        if (!pins.length) {
          pins = undefined;
          base.look = 'photo';
        }
      }
      // the photo the user chose goes behind it, whatever it is about
      if (r.backgroundPlace && base.regionKey) {
        base.imageKey = undefined;
        base.photoHotelId = undefined;
        base.logoKey = undefined;
      }
      const bgHotel = !r.backgroundPlace && r.backgroundHotelId ? d.hotelsById.get(r.backgroundHotelId) : undefined;
      if (bgHotel) {
        const v = d.visual(bgHotel);
        if (v.imageKey || v.regionKey) {
          base.imageKey = v.imageKey;
          base.regionKey = v.regionKey ?? base.regionKey;
          base.photoHotelId = bgHotel.id;
        }
      }
      // never the same photo and logo twice: when a hotel card already shows the background's hotel, the place's own
      // photo goes behind instead, and the card carries the logo (it showed Moxy Tromsø's photo and logo twice)
      if (rows?.length && !r.backgroundHotelId && rows.some((x) => (x.imageKey && x.imageKey === base.imageKey) || x.hotelId === base.photoHotelId)) {
        base.regionKey = base.regionKey ?? rows[0].regionKey;
        if (base.regionKey) {
          base.imageKey = undefined;
          base.photoHotelId = undefined;
        }
        base.logoKey = undefined;
      }
      // no blocks at all is just the photo and its name; blocks with nothing to show yet say so
      if (!tiles.length && !rows?.length && r.blocks.length) tiles.push({ label: 'StayOdds', value: 'Nothing yet', symbol: 'sparkles', detail: r.subject.kind === 'trip' ? 'Add dates or flights' : r.subject.kind === 'hotel' ? 'Watch its price' : r.subject.kind === 'shortlist' ? 'Save a hotel' : 'Pick two hotels' }); // short: it must fit a watch
      // the first tile is the big one; the rest sit beside or under it
      const [hero, ...rest] = tiles;
      out.push({ ...base, hero: hero ?? undefined, tiles: rest, rows: rows?.length ? rows : undefined, ...(rows?.length && r.blocks[0] && isHotelsBlock(r.blocks[0]) ? { rowsFirst: true } : rows?.length ? { rowsAt: Math.max(0, rowsAt - 1) } : {}), pins, relevance });
    } catch {
      // one broken recipe never stops the others
    }
  }
  return out;
}

/** the hotels a made widget shows, so lib/widgetSync.ts saves their photos for the widgets */
export function recipeHotelIds(recipes: WidgetRecipe[]): string[] {
  return recipes.flatMap((r) => [...(r.subject.kind === 'hotel' ? [r.subject.hotelId] : []), ...(r.backgroundHotelId ? [r.backgroundHotelId] : [])]);
}

/**
 * The made widget on the watch face, for the picture on the Make a widget page: the first block big, the next two as lines
 * (the same words as MyFace in targets/watch-widgets/StayOddsWatchWidgets.swift, which draws the real one).
 */
/** the picks under the big one as lines, in the order they were tapped. Watch apps before 1.8.18 leave the hotels out */
function picksOf(w: WidgetCustom, line: (x: CustomTile) => string, hotels: boolean): string[] {
  const out = w.tiles.map(line);
  const row = w.rows?.[0];
  if (hotels && row && w.hero && !w.rowsFirst && w.rowsAt != null) out.splice(w.rowsAt, 0, `${row.title} ${row.value}`.trim());
  return out;
}

export function watchFace(w: WidgetCustom, now = Date.now(), /** this watch app draws the hotels under the big one too */ hotels = false): { big: string; score: boolean; lines: string[]; ground: 'photo' | 'dark' | 'cream' | 'sun' | 'ours' | 'teal' } {
  const isWx = (x: CustomTile) => x.value.includes('°');
  const days = (x: CustomTile) => (x.countdownMs && x.countdownMs - now > 36 * 3600000 ? `${calDays(now, x.countdownMs)} days` : null);
  const line = (x: CustomTile): string => {
    const d = days(x);
    if (d && x.symbol !== 'key.fill') return `${d} to go`;
    return isWx(x) || x.airlineLogoKey || x.value.includes(' · ') ? x.value : `${x.label} ${x.value}`;
  };
  const h = w.hero;
  const row = w.rows?.[0];
  let big = w.title;
  let score = false;
  let lines: (string | undefined)[] = [];
  const rest = picksOf(w, line, hotels);
  if (h && !(w.rowsFirst && row)) {
    const d = days(h);
    const left = h.countdownMs ? h.countdownMs - now : 0;
    const parts = (h.detail ?? '').split(' · ');
    if (h.airlineLogoKey && parts.length > 2 && left > 0) {
      big = parts[parts.length - 1];
      lines = [left > DAY ? `${h.value} · ${parts[1]}` : `${h.value} · ${parts[0]}`, ...rest];
    } else if (d) {
      big = d;
      lines = [...(h.symbol === 'key.fill' ? [`${h.label} ${h.value}`] : []), ...rest, w.title];
    } else if (left > 0) {
      big = `${Math.floor(left / 3600000)}:${String(Math.floor((left % 3600000) / 60000)).padStart(2, '0')}`;
      lines = [h.label, ...rest, h.detail];
    } else {
      big = h.value;
      score = h.symbol === 'star.fill' && h.value.endsWith('%');
      const named = score || h.symbol === 'tag.fill';
      if (hotels && isWx(h) && rest.length > 1) lines = rest;
      else lines = [named ? (score && w.deepLink === 'stayodds://compare' ? h.detail : w.title) : h.label, ...rest, named ? h.label : h.detail];
    }
  } else if (row) {
    big = row.value || row.title;
    score = big.endsWith('%');
    lines = [row.title, h ? line(h) : undefined, w.rows?.[1] ? `${w.rows[1].title} ${w.rows[1].value}` : undefined];
  }
  const ground = w.look === 'dark' ? 'dark' : w.look === 'light' ? 'cream' : w.look === 'colour' ? (score ? 'ours' : h && isWx(h) ? 'sun' : 'teal') : 'photo';
  return { big, score, lines: [...new Set(lines.filter((x): x is string => Boolean(x) && x !== big))].slice(0, 2), ground };
}

/**
 * The made widget on an Android watch, for the picture on the Make a widget page: a small line, the first block big and the next
 * two as lines, on black (the same words as MyFace in targets/wear MyWidget.kt, which draws the real one).
 */
export function wearFace(w: WidgetCustom, now = Date.now(), hotels = false): { top: string; big: string; score: number | null; lines: string[]; photo: boolean; colour: 'score' | 'sun' | 'teal' | null } {
  const isWx = (x: CustomTile) => x.value.includes('°');
  const far = (x: CustomTile) => (x.countdownMs && x.countdownMs - now > 36 * 3600000 ? calDays(now, x.countdownMs) : null);
  const line = (x: CustomTile): string => {
    const d = far(x);
    if (d && x.symbol !== 'key.fill') return inTime(d);
    return isWx(x) || x.airlineLogoKey || x.value.includes(' · ') ? x.value : `${x.label} ${x.value}`;
  };
  const h = w.hero;
  const row = w.rows?.[0];
  const rest = picksOf(w, line, hotels);
  let top = '';
  let big = w.title;
  let lines: (string | undefined)[] = [];
  if (h && !(w.rowsFirst && row)) {
    const d = far(h);
    const left = h.countdownMs ? h.countdownMs - now : 0;
    const parts = (h.detail ?? '').split(' · ');
    top = h.label;
    big = h.value;
    if (h.symbol === 'suitcase' || h.symbol === 'sparkles') {
      top = 'StayOdds';
      lines = [h.label, h.detail];
    } else if (h.airlineLogoKey && parts.length > 2 && left > 0) {
      big = parts[parts.length - 1];
      lines = [left > DAY ? `${h.value} · ${parts[1]}` : `${h.value} · ${parts[0]}`, ...rest];
    } else if (d) {
      big = timeLength(d);
      lines = [h.symbol === 'key.fill' ? h.value : undefined, ...rest, h.symbol === 'key.fill' ? h.detail : undefined, w.title];
    } else if (left > 0) {
      big = t('{0} hr {1} min', { 0: Math.floor(left / 3600000), 1: Math.floor((left % 3600000) / 60000) });
      lines = [...rest, h.detail, w.title];
    } else if (isWx(h)) {
      const at = h.value.indexOf(' ');
      big = at > 0 ? h.value.slice(0, at) : h.value;
      const words = at > 0 ? h.value.slice(at + 1) : undefined;
      lines = rest.length < 2 ? [words, ...rest, h.detail] : [...rest, words];
    } else {
      const scored = h.symbol === 'star.fill' && h.value.endsWith('%');
      const named = scored || h.symbol === 'tag.fill';
      lines = [named ? (scored && w.deepLink === 'stayodds://compare' ? h.detail : w.title) : undefined, ...rest, h.detail, w.title];
    }
  } else if (row) {
    top = w.title;
    big = row.value || row.title;
    lines = [row.value ? row.title : undefined, h ? line(h) : undefined, ...rest, w.rows?.[1] ? `${w.rows[1].title} ${w.rows[1].value}` : undefined];
  }
  const score = /^\d+%$/.test(big) ? parseInt(big, 10) : null;
  return {
    top,
    big,
    score,
    lines: [...new Set(lines.filter((x): x is string => Boolean(x) && x !== big && x !== top))].slice(0, 2),
    photo: (w.look ?? 'photo') === 'photo' || w.look === 'map',
    colour: score != null ? 'score' : w.look !== 'colour' ? null : h && isWx(h) ? 'sun' : 'teal',
  };
}
