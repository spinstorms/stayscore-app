import AsyncStorage from '@react-native-async-storage/async-storage';
import { flightYear } from './flightYear';
import { atLeastVersion } from './nativeVersion';
import Constants from 'expo-constants';
import type { PriceWatch } from './priceWatch';
import { getCurrencySymbol, type TripCurrencyCode } from './tripExport';
import { loadTicks } from './packing';

/**
 * 1.4.2 (Oliver 14 Dec: "everything should have a widget and a complication"): the data for the Passport, Price watch
 * and Packing widgets on iPhone, Apple Watch and Android. Each part is optional, so a widget without its data shows
 * its own empty state.
 */
export interface WidgetPassport {
  year: number;
  flights: number;
  flown: number;
  miles: number;
  hours: number;
  airports: number;
  /** times round the world */
  laps: number;
  /** the airports in the order flown, up to 8 (LHR, BKK, DPS) */
  route: string[];
}
/** 1.7.0 Window seat widget: the side to sit on for the next flight and what goes past (lib/windowSeat.ts) */
export interface WidgetWindowSeat {
  /** "JL 114" */
  flight: string;
  airlineLogoKey?: string;
  from: string;
  to: string;
  /** the landing country's photo behind it */
  regionKey?: string;
  side: 'left' | 'right';
  /** "Sit on the left", in the app's language */
  title: string;
  /** "Left" */
  short: string;
  /** "Your seat 14A is on this side." or "Window seats are A." */
  seat?: string;
  /** 1.7.3 draws 'shade' (sunglasses from 1.8.4) and 'night' (a moon); older widgets get the nearest picture they have */
  see: { kind: 'sunset' | 'sunrise' | 'sight' | 'shade' | 'night'; name: string; time: string }[];
  arrMs: number;
  carrier: string;
  date: string;
}
export interface WidgetPriceWatch {
  hotelId: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  /** "£" */
  symbol: string;
  total: number;
  /** what it cost when you started watching, or what you paid */
  startTotal: number;
  /** the price before today's drop, when there is a new low */
  dropFrom?: number;
  booked?: boolean;
  /** 1.4.3: not watched yet; the next stay's live price, shown with "Tap to watch" */
  suggest?: boolean;
}
export interface WidgetPacking {
  tripId: string;
  tripName: string;
  done: number;
  total: number;
  /** days to the trip; 0 = today */
  inDays: number;
  start: string;
}

const EARTH_MI = 24901;

export async function passportFor(homeZone: string): Promise<WidgetPassport | null> {
  // required here, not imported: FlightsScreen imports widgetSync, which imports this file
  const fs = require('../components/FlightsScreen') as typeof import('../components/FlightsScreen');
  const all = (await fs.loadAllFlights(homeZone)).filter((f) => !f.who);
  const own = all.some((f) => !f.demo) ? all.filter((f) => !f.demo) : [];
  if (!own.length) return null;
  const now = Date.now();
  const year = new Date().getFullYear();
  const sel = own.filter((f) => flightYear(f) === year).sort((a, b) => a.dep - b.dep);
  if (!sel.length) return null;
  const miles = sel.reduce((s, f) => s + (fs.flightMiles(f.leg) ?? 0), 0);
  const ms = sel.reduce((s, f) => s + Math.max(0, f.arr - f.dep), 0);
  const route: string[] = [];
  for (const f of sel) {
    if (route[route.length - 1] !== f.leg.fromCode && f.leg.fromCode) route.push(f.leg.fromCode);
    if (f.leg.toCode) route.push(f.leg.toCode);
  }
  return {
    year,
    flights: sel.length,
    flown: sel.filter((f) => f.dep <= now).length,
    miles,
    hours: Math.round(ms / 3600000),
    airports: new Set(sel.flatMap((f) => [f.leg.fromCode, f.leg.toCode]).filter(Boolean)).size,
    laps: Math.round((miles / EARTH_MI) * 10) / 10,
    route: route.slice(0, 8),
  };
}

/** your next flight and the side to sit on; a flight that is dark all the way says either side is fine */
export async function windowSeatFor(homeZone: string): Promise<WidgetWindowSeat | null> {
  if (!atLeastVersion(1, 7, 0)) return null;
  const fs = require('../components/FlightsScreen') as typeof import('../components/FlightsScreen');
  const { darkAllTheWay, pickForFlight, sightName, sightTime } = require('./flightWindow') as typeof import('./flightWindow');
  const { seatSide, windowLetter } = require('./windowSeat') as typeof import('./windowSeat');
  const { flightLogoKeys } = require('./aircraft') as typeof import('./aircraft');
  const { AIRLINE_LOGO_ASSETS } = require('./airlineLogoAssets') as typeof import('./airlineLogoAssets');
  const { airportRegionKey } = require('./flightBoardWidget') as typeof import('./flightBoardWidget');
  const { t } = require('./i18n') as typeof import('./i18n');
  const now = Date.now();
  const next = (await fs.loadAllFlights(homeZone)).filter((f) => !f.who && !f.demo && f.arr > now && !(f as { noTimes?: boolean }).noTimes).sort((a, b) => a.dep - b.dep).slice(0, 6);
  for (const f of next) {
    const from = f.leg.fromCode?.toUpperCase();
    const to = f.leg.toCode?.toUpperCase();
    const pick = pickForFlight(from, to, f.dep, f.arr);
    if (!from || !to || (!pick && !darkAllTheWay(from, to, f.dep, f.arr))) continue;
    const left = pick?.side !== 'right';
    const mine = seatSide(f.leg.seat, f.leg.aircraft);
    const letter = pick ? windowLetter(pick.side, f.leg.aircraft) : '';
    const knows = atLeastVersion(1, 7, 3);
    const carrier = (f.leg.carrier || '').toUpperCase();
    return {
      flight: carrier.replace(/^([A-Z0-9]{2})\s?(\d)/, '$1 $2'),
      airlineLogoKey: carrier ? flightLogoKeys(carrier, null, (c) => !!AIRLINE_LOGO_ASSETS[c]).airlineLogoKey : undefined,
      from, to,
      regionKey: airportRegionKey(to),
      side: pick?.side ?? 'left',
      title: !pick ? t('Either side is fine') : left ? t('Sit on the left') : t('Sit on the right'),
      short: !pick ? t('Either side') : left ? t('Left') : t('Right'),
      seat: !pick ? undefined : mine ? (mine === pick.side ? t('Your seat {seat} is on this side.', { seat: f.leg.seat! }) : t('Your seat {seat} is on the other side.', { seat: f.leg.seat! })) : letter ? t('Window seats are {letter}.', { letter }) : undefined,
      see: !pick ? [{ kind: knows ? 'night' : 'sunset', name: t('Dark all the way'), time: '' }] : pick.see.slice(0, 3).map((x) => ({ kind: x.kind, name: sightName(x), time: sightTime(x, { dep: f.dep, arr: f.arr, fromCode: from, toCode: to }) })),
      arrMs: f.arr,
      carrier: carrier.replace(/\s/g, ''),
      date: f.leg.date || '',
    };
  }
  return null;
}

/**
 * 1.4.3 (Oliver 14 Dec: the empty Price watch widget "doesn't seem to do anything"): with nothing watched, the widget
 * shows the next stay of your trips and its live price, marked as a suggestion ("Tap to watch"). Builds before 1.4.3
 * can't mark it, so they keep the empty state.
 */
function widgetTakesSuggestion(): boolean {
  return atLeastVersion(1, 4, 3);
}

const SUGGEST_KEY = 'stayodds_price_suggest_v1';

/** the next stay (check-in after today) of any trip, at a hotel we can price, with its live total: looked up at most
 * once a day (the live price service has a daily allowance) */
async function nextStayPrice(trips: { id: string }[], hotels: unknown[]): Promise<WidgetPriceWatch | null> {
  const { tripStartDate, tripStopDates } = require('./packing') as typeof import('./packing');
  const { baseHotelId, fetchLiveStopRate, getCachedLiveStopRate } = require('./tripExport') as typeof import('./tripExport');
  const { userCurrency } = require('./deviceCurrency') as typeof import('./deviceCurrency');
  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse((await AsyncStorage.getItem('stayodds_trip_plan_meta_v2')) || '{}');
  } catch {
    return null;
  }
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  type Stop = { stopId: string; checkIn: string; checkOut: string; hotel: { name: string; nuiteeHotelId?: string | null } };
  let next: Stop | null = null;
  for (const trip of trips) {
    const m = meta[trip.id] as never;
    const start = tripStartDate(m);
    if (!start) continue;
    for (const s of tripStopDates(trip as never, m, hotels as never, start) as Stop[]) {
      if (s.checkIn <= today || !s.hotel?.nuiteeHotelId) continue;
      if (!next || s.checkIn < next.checkIn) next = s;
    }
  }
  if (!next) return null;
  const currency = (await userCurrency()) as TripCurrencyCode;
  const key = `${next.hotel.nuiteeHotelId}|${next.checkIn}|${next.checkOut}|${currency}`;
  let total: number | null = null;
  try {
    const c = JSON.parse((await AsyncStorage.getItem(SUGGEST_KEY)) || 'null') as { key: string; total: number; at: number } | null;
    if (c && c.key === key && Date.now() - c.at < 24 * 3600 * 1000) total = c.total;
  } catch {
    /* look it up again */
  }
  if (total == null) {
    const cached = getCachedLiveStopRate(next.hotel.nuiteeHotelId, next.checkIn, next.checkOut, currency);
    const rate = cached !== undefined ? cached : await fetchLiveStopRate(next.hotel.nuiteeHotelId!, next.checkIn, next.checkOut, currency).catch(() => null);
    if (!rate || !(rate.total > 0)) return null;
    total = Math.round(rate.total);
    await AsyncStorage.setItem(SUGGEST_KEY, JSON.stringify({ key, total, at: Date.now() })).catch(() => undefined);
  }
  return {
    hotelId: baseHotelId(next.stopId),
    hotelName: next.hotel.name,
    checkIn: next.checkIn,
    checkOut: next.checkOut,
    symbol: getCurrencySymbol(currency),
    total,
    startTotal: total,
    suggest: true,
  };
}

/** the watched stay with news first (a new low), then the soonest booked stay, then the soonest watch; with none,
 * the next stay's live price as a suggestion (1.4.3 and later) */
export async function priceWatchFor(trips?: { id: string }[], hotels?: unknown[]): Promise<WidgetPriceWatch | null> {
  const watched = await watchedPrice();
  if (watched || !trips?.length || !hotels?.length || !widgetTakesSuggestion()) return watched;
  return nextStayPrice(trips, hotels).catch(() => null);
}

async function watchedPrice(): Promise<WidgetPriceWatch | null> {
  return (await allWatchedPrices())[0] ?? null;
}

/** N149: every watched or booked stay still ahead, news first, so a widget can be set to one of them (Edit Widget) */
export async function allWatchedPrices(): Promise<WidgetPriceWatch[]> {
  const raw = await AsyncStorage.getItem('stayodds_price_watch_v1').catch(() => null);
  if (!raw) return [];
  let list: PriceWatch[] = [];
  try {
    list = JSON.parse(raw) as PriceWatch[];
  } catch {
    return [];
  }
  const today = new Date().toISOString().slice(0, 10);
  list = list.filter((w) => w.checkIn >= today && w.lastTotal > 0);
  const drop = (w: PriceWatch) => (w.dropFrom && w.dropFrom > w.lastTotal ? 1 : 0);
  list.sort((a, b) => drop(b) - drop(a) || Number(!!b.booked) - Number(!!a.booked) || a.checkIn.localeCompare(b.checkIn));
  return list.slice(0, 12).map((w) => ({
    hotelId: w.hotelId,
    hotelName: w.hotelName,
    checkIn: w.checkIn,
    checkOut: w.checkOut,
    symbol: getCurrencySymbol(w.currency as TripCurrencyCode),
    total: Math.round(w.lastTotal),
    startTotal: Math.round(w.startTotal),
    dropFrom: drop(w) ? Math.round(w.dropFrom!) : undefined,
    booked: w.booked,
  }));
}

/** your own trip starting within 14 days: how much is packed */
export async function packingFor(trips: { id: string; hotelIds: string[] }[], hotels: unknown[], onlyTrip?: string): Promise<WidgetPacking | null> {
  const { packingTrip, buildPackingList } = require('./packing') as typeof import('./packing');
  const p = await packingTrip(trips as never, hotels as never, false, onlyTrip);
  if (!p || p.demo) return null;
  const ids = new Set(buildPackingList(p, null).map((i) => i.id));
  const done = (await loadTicks(p.trip.id)).filter((id) => ids.has(id)).length;
  return { tripId: p.trip.id, tripName: p.trip.name, done, total: ids.size, inDays: p.inDays, start: p.start };
}
