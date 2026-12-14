import AsyncStorage from '@react-native-async-storage/async-storage';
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
  const sel = own.filter((f) => new Date(f.dep).getFullYear() === year).sort((a, b) => a.dep - b.dep);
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

/** the watched stay with news first (a new low), then the soonest booked stay, then the soonest watch */
export async function priceWatchFor(): Promise<WidgetPriceWatch | null> {
  const raw = await AsyncStorage.getItem('stayodds_price_watch_v1').catch(() => null);
  if (!raw) return null;
  let list: PriceWatch[] = [];
  try {
    list = JSON.parse(raw) as PriceWatch[];
  } catch {
    return null;
  }
  const today = new Date().toISOString().slice(0, 10);
  list = list.filter((w) => w.checkIn >= today && w.lastTotal > 0);
  if (!list.length) return null;
  const drop = (w: PriceWatch) => (w.dropFrom && w.dropFrom > w.lastTotal ? 1 : 0);
  list.sort((a, b) => drop(b) - drop(a) || Number(!!b.booked) - Number(!!a.booked) || a.checkIn.localeCompare(b.checkIn));
  const w = list[0];
  return {
    hotelId: w.hotelId,
    hotelName: w.hotelName,
    checkIn: w.checkIn,
    checkOut: w.checkOut,
    symbol: getCurrencySymbol(w.currency as TripCurrencyCode),
    total: Math.round(w.lastTotal),
    startTotal: Math.round(w.startTotal),
    dropFrom: drop(w) ? Math.round(w.dropFrom!) : undefined,
    booked: w.booked,
  };
}

/** your own trip starting within 14 days: how much is packed */
export async function packingFor(trips: { id: string; hotelIds: string[] }[], hotels: unknown[]): Promise<WidgetPacking | null> {
  const { packingTrip, buildPackingList } = require('./packing') as typeof import('./packing');
  const p = await packingTrip(trips as never, hotels as never);
  if (!p || p.demo) return null;
  const ids = new Set(buildPackingList(p, null).map((i) => i.id));
  const done = (await loadTicks(p.trip.id)).filter((id) => ids.has(id)).length;
  return { tripId: p.trip.id, tripName: p.trip.name, done, total: ids.size, inDays: p.inDays, start: p.start };
}
