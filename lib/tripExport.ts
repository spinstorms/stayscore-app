import { fmtNum } from './format';
import { gapDays } from './tripGaps';
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';
import { lightImpact } from './haptics';
import { getBestMonths, isBestInMonth } from './insights';
import { computeStayOdds } from './scoring';
import type { Hotel } from './types';

export type TransportMode = 'flight' | 'seaplane' | 'boat' | 'train' | 'transfer';

export type TripCurrencyCode = 'GBP' | 'EUR' | 'USD' | 'AUD' | 'CAD' | 'CHF' | 'JPY' | 'SGD' | 'AED';

export interface TripCurrencyInfo {
  code: TripCurrencyCode;
  symbol: string;
  label: string;
}

export const TRIP_CURRENCIES: TripCurrencyInfo[] = [
  { code: 'GBP', symbol: '£', label: '£ GBP' },
  { code: 'EUR', symbol: '€', label: '€ EUR' },
  { code: 'USD', symbol: '$', label: '$ USD' },
  { code: 'AUD', symbol: 'A$', label: 'A$ AUD' },
  { code: 'CAD', symbol: 'C$', label: 'C$ CAD' },
  { code: 'CHF', symbol: 'CHF ', label: 'CHF' },
  { code: 'JPY', symbol: '¥', label: '¥ JPY' },
  { code: 'SGD', symbol: 'S$', label: 'S$ SGD' },
  { code: 'AED', symbol: 'AED ', label: 'AED' },
];

export const DEFAULT_USD_RATES: Record<TripCurrencyCode, number> = {
  USD: 1,
  GBP: 0.79,
  EUR: 0.92,
  AUD: 1.54,
  CAD: 1.40,
  CHF: 0.88,
  JPY: 152,
  SGD: 1.34,
  AED: 3.6725,
};

let cachedFxRates: Record<TripCurrencyCode, number> | null = null;
let fxPromise: Promise<Record<TripCurrencyCode, number>> | null = null;

/** Fetch live free ECB exchange rates (from USD) via Frankfurter API, with instant offline fallback. */
export async function loadTripFxRates(): Promise<Record<TripCurrencyCode, number>> {
  if (cachedFxRates) return cachedFxRates;
  if (!fxPromise) {
    fxPromise = fetch('https://api.frankfurter.dev/v1/latest?from=USD&to=GBP,EUR,AUD,CAD,CHF,JPY,SGD')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const next: Record<TripCurrencyCode, number> = { ...DEFAULT_USD_RATES };
        if (data && data.rates && typeof data.rates === 'object') {
          for (const k of ['GBP', 'EUR', 'AUD', 'CAD', 'CHF', 'JPY', 'SGD'] as TripCurrencyCode[]) {
            const v = Number(data.rates[k]);
            if (Number.isFinite(v) && v > 0) next[k] = v;
          }
        }
        cachedFxRates = next;
        return next;
      })
      .catch(() => ({ ...DEFAULT_USD_RATES }));
  }
  return fxPromise;
}

export function getCurrencySymbol(code: TripCurrencyCode): string {
  return TRIP_CURRENCIES.find((c) => c.code === code)?.symbol ?? '$';
}

export function convertFromUsd(
  usdAmount: number,
  currency: TripCurrencyCode,
  rates: Record<TripCurrencyCode, number> = DEFAULT_USD_RATES
): number {
  const rate = rates[currency] ?? DEFAULT_USD_RATES[currency] ?? 1;
  return Math.round(usdAmount * rate);
}

export function convertToUsd(
  localAmount: number,
  currency: TripCurrencyCode,
  rates: Record<TripCurrencyCode, number> = DEFAULT_USD_RATES
): number {
  const rate = rates[currency] ?? DEFAULT_USD_RATES[currency] ?? 1;
  return Math.round(localAmount / (rate || 1));
}

export function formatTripMoney(
  usdAmount: number,
  currency: TripCurrencyCode = 'GBP',
  rates: Record<TripCurrencyCode, number> = DEFAULT_USD_RATES
): string {
  const converted = convertFromUsd(usdAmount, currency, rates);
  return `${getCurrencySymbol(currency)}${fmtNum(converted)}`;
}

export interface TransportLeg {
  mode: TransportMode;
  carrier?: string;
  duration?: string;
  cost?: number;
  notes?: string;
  /** local departure date YYYY-MM-DD (typed in or imported from a booking) */
  date?: string;
  /** local departure time HH:mm */
  departTime?: string;
  arriveTime?: string;
  /** the times this flight usually keeps: that day's own were not out yet, and are asked for again nearer the day */
  usualTimes?: boolean;
  fromCode?: string;
  toCode?: string;
  bookingRef?: string;
  seat?: string;
  terminal?: string;
  /** departure gate (shown big on the boarding Live Activity) */
  gate?: string;
  /** aircraft type, typed or looked up ("787-9", "A350") */
  aircraft?: string;
  /** the onward flights of the same journey, in order (TOS to WAW, then WAW to LHR): a connection never replaces the
   * first flight (Oliver 19 Dec: "I should be able to add as many flights on a day as possible") */
  connections?: TransportLeg[];
}

/** A journey's flights in order: the leg itself, then its connections (each without nested connections). */
export function legFlights(leg?: TransportLeg | null): TransportLeg[] {
  if (!leg) return [];
  const { connections, ...first } = leg;
  return [first, ...(connections || []).map(({ connections: _c, ...x }) => x)];
}

/** Every flight / boat / train in a trip plan, connections included, in trip order. */
export function allTripLegs(m?: Partial<TripPlanMeta> | null): TransportLeg[] {
  if (!m) return [];
  return [...legFlights(m.arrivalLeg), ...Object.values(m.legsByPair || {}).flatMap((l) => legFlights(l)), ...legFlights(m.departureLeg)];
}

/** Another flight in the place of `old`: what belongs to the booking stays with it. The cost and notes always, the booking
 * code with the same airline, the seat and terminal only on the very same flight number. */
export function swapFlight(old: TransportLeg, leg: TransportLeg): TransportLeg {
  const bare = (x?: string) => (x || '').replace(/\s/g, '').toUpperCase();
  const sameNo = !!bare(leg.carrier) && bare(leg.carrier) === bare(old.carrier);
  const sameLine = !!bare(leg.carrier) && bare(leg.carrier).slice(0, 2) === bare(old.carrier).slice(0, 2);
  const kept: Partial<TransportLeg> = {
    cost: old.cost,
    notes: old.notes,
    bookingRef: leg.bookingRef || (sameLine ? old.bookingRef : undefined),
    seat: leg.seat || (sameNo ? old.seat : undefined),
    terminal: leg.terminal || (sameNo ? old.terminal : undefined),
  };
  const out: TransportLeg = { ...leg };
  for (const [k, v] of Object.entries(kept)) if (v !== undefined && v !== '') (out as unknown as Record<string, unknown>)[k] = v;
  return out;
}

/** One journey from several flights: sorted by date and time, duplicates dropped, the first holding the rest. */
export function chainLegs(legs: TransportLeg[]): TransportLeg {
  const seen = new Set<string>();
  const flat = legs.flatMap((l) => legFlights(l)).filter((l) => {
    // a seaplane and a speedboat on the same day, neither with a number or airports, are two (1 Jan 2027)
    const k = l.carrier || l.fromCode || l.toCode ? flightLegKey(l) : `${l.mode}|${l.date}|${l.departTime || ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  flat.sort((a, b) => `${a.date || ''} ${a.departTime || ''}`.localeCompare(`${b.date || ''} ${b.departTime || ''}`));
  const [first, ...rest] = flat;
  return rest.length ? { ...first, connections: rest } : first;
}

export interface TripPlanMeta {
  startDate?: string; // YYYY-MM-DD
  /** the flight (flightLegKey) that gave the trip its start date, when nobody chose one: moved away, the date goes with it */
  startFrom?: string;
  nightsByHotel: Record<string, number>;
  /** days between the hotel before and this one, by stop id (lib/tripGaps.ts); none = straight after it */
  gapBefore?: Record<string, number>;
  rateByHotel: Record<string, number>;
  order: string[];
  legsByPair: Record<string, TransportLeg>;
  /** getting there: the flight / boat before the first stop */
  arrivalLeg?: TransportLeg;
  /** going home: the flight / boat after the last stop */
  departureLeg?: TransportLeg;
  /** check-in date taken from a booking (screenshot / email / calendar), by stop id; lets a second booking at the same hotel become its own stop */
  bookedCheckIn?: Record<string, string>;
}

export const TRANSPORT_MODES: { key: TransportMode; label: string; emoji: string; icon: string }[] = [
  { key: 'flight', label: 'Flight', emoji: '✈', icon: 'airplane-outline' },
  { key: 'seaplane', label: 'Seaplane', emoji: '🛩', icon: 'paper-plane-outline' },
  { key: 'boat', label: 'Boat / Ferry', emoji: '⛴', icon: 'boat-outline' },
  { key: 'train', label: 'Train', emoji: '🚄', icon: 'train-outline' },
  { key: 'transfer', label: 'Private Car', emoji: '🚘', icon: 'car-outline' },
];

/** A hotel can appear more than once in a trip (e.g. Bangkok → Samui → back to Bangkok).
 * Repeat stays live only in meta.order as `<hotelId>~r<n>`; every link or lookup uses the base id. */
export const REPEAT_STAY_SEP = '~r';
export function baseHotelId(stopId: string): string {
  const i = stopId.indexOf(REPEAT_STAY_SEP);
  return i > 0 ? stopId.slice(0, i) : stopId;
}
export function isRepeatStay(stopId: string): boolean {
  return stopId.indexOf(REPEAT_STAY_SEP) > 0;
}
/** Ordered stop ids (repeat stays included) for a trip's hotel list and saved order. */
export function orderedStopIds(hotelIds: string[], order: string[] | undefined): string[] {
  const idSet = new Set(hotelIds);
  const custom = (order || []).filter((id) => idSet.has(baseHotelId(id)));
  return [...custom, ...hotelIds.filter((id) => !custom.includes(id))];
}

/** one flight's id across screens: Flights opens the planner's editor on it (?edit=) */
export function flightLegKey(leg: { carrier?: string; date?: string; fromCode?: string; toCode?: string }): string {
  return `${(leg.carrier || '').replace(/\s/g, '')}|${leg.date}|${leg.fromCode}|${leg.toCode}`;
}

export function legPairKey(fromId: string, toId: string): string {
  return `${fromId}__${toId}`;
}

/** Straight-line Haversine distance in kilometres between two hotels with coordinates. */
export function distanceKmBetween(a: Hotel, b: Hotel): number | null {
  if (
    typeof a.lat !== 'number' ||
    typeof a.lng !== 'number' ||
    typeof b.lat !== 'number' ||
    typeof b.lng !== 'number' ||
    !Number.isFinite(a.lat) ||
    !Number.isFinite(a.lng) ||
    !Number.isFinite(b.lat) ||
    !Number.isFinite(b.lng)
  ) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** Parse indicative numeric nightly rate from priceRange text like "$850+" or "£620–£900". */
export function parseIndicativeRate(priceRange?: string): number | null {
  if (!priceRange) return null;
  const m = priceRange.replace(/,/g, '').match(/(\d{2,5})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 50 && n <= 25000 ? n : null;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function defaultStartDateForMonth(month?: number): string {
  const now = new Date();
  const targetM = month && month >= 1 && month <= 12 ? month : now.getMonth() + 2;
  const normalizedM = ((targetM - 1) % 12) + 1;
  const year = normalizedM <= now.getMonth() + 1 ? now.getFullYear() + 1 : now.getFullYear();
  const mm = String(normalizedM).padStart(2, '0');
  return `${year}-${mm}-10`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || new Date().getFullYear(), (m || 1) - 1, d || 1));
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDateIso(iso: string): string {
  const dt = parseIsoDate(iso);
  return `${dt.getUTCDate()} ${MONTHS_SHORT[dt.getUTCMonth()]}`;
}

export function formatFullDateIso(iso: string): string {
  const dt = parseIsoDate(iso);
  // day first, as everywhere else in the app ("10 Jul 2027"; Oliver 9 Dec: the trip sheet said "Jul 10, 2027")
  return `${dt.getUTCDate()} ${MONTHS_SHORT[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

const LIVE_HOTEL_RATES_URL = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/live-hotel-rates';

export interface LiveStopRate {
  /** all-in: the public price paid online plus taxes and fees charged at the hotel */
  total: number;
  perNight: number;
  nights: number;
  currency: TripCurrencyCode;
  refundable: boolean;
  /** paid when booking */
  prepaid?: number;
  /** resort fee, city tax etc. paid at the hotel */
  payAtHotel?: number;
  fees?: { name: string; amount: number }[];
  room?: string;
  board?: string;
  offers?: number;
  flexibleTotal?: number | null;
  breakfastTotal?: number | null;
  lowestWholesale?: number;
  fetchedAt?: string;
}

const liveStopRateCache = new Map<string, LiveStopRate | null>();
let liveRatesCapped = false;
/** true when the last live price lookup came back empty because the service's daily allowance was used up */
export function liveRatesBusy(): boolean {
  return liveRatesCapped;
}

export function liveStopRateKey(
  nuiteeHotelId: string,
  checkIn: string,
  checkOut: string,
  currency: TripCurrencyCode
): string {
  return `${nuiteeHotelId}|${checkIn}|${checkOut}|${currency}`;
}

export function getCachedLiveStopRate(
  nuiteeHotelId: string | null | undefined,
  checkIn: string,
  checkOut: string,
  currency: TripCurrencyCode
): LiveStopRate | null | undefined {
  if (!nuiteeHotelId) return undefined;
  const k = liveStopRateKey(nuiteeHotelId, checkIn, checkOut, currency);
  return liveStopRateCache.has(k) ? liveStopRateCache.get(k) : undefined;
}

/** one hotel's answer from live-hotel-rates, or null when it has no rooms */
function parseLiveRate(r: any, currency: TripCurrencyCode, fetchedAt?: unknown): LiveStopRate | null {
  if (!(r && typeof r.total === 'number' && Number.isFinite(r.total) && r.total > 0)) return null;
  const nights = Math.max(1, Number(r.nights || 1));
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : undefined);
  const parsed: LiveStopRate = {
    total: Math.round(r.total),
    perNight: Math.round(r.perNight || r.total / nights),
    nights,
    currency,
    refundable: Boolean(r.refundable),
    prepaid: num(r.prepaid),
    payAtHotel: num(r.payAtHotel),
    fees: Array.isArray(r.fees) ? r.fees.filter((f: any) => f && typeof f.amount === 'number') : undefined,
    room: typeof r.room === 'string' ? r.room : undefined,
    board: typeof r.board === 'string' ? r.board : undefined,
    offers: num(r.offers),
    flexibleTotal: num(r.flexibleTotal) ?? null,
    breakfastTotal: num(r.breakfastTotal) ?? null,
    lowestWholesale: num(r.lowestWholesale),
    fetchedAt: typeof fetchedAt === 'string' ? fetchedAt : new Date().toISOString(),
  };
  return parsed;
}

/**
 * Prices for many hotels at once (the map's "Prices for your dates", search results): the service takes five hotels a
 * call, so twelve Rovaniemi hotels are three calls. Answers land in the same cache as the hotel page's dates box, so
 * opening a priced hotel shows its price straight away. A hotel with no rooms is remembered as null; a failed or
 * capped call is not remembered, so a later look asks again.
 */
export async function fetchLiveStopRates(
  ids: string[],
  checkIn: string,
  checkOut: string,
  currency: TripCurrencyCode,
  adults = 2
): Promise<Record<string, LiveStopRate | null>> {
  const out: Record<string, LiveStopRate | null> = {};
  const todo: string[] = [];
  for (const id of Array.from(new Set(ids.filter(Boolean)))) {
    const k = liveStopRateKey(id, checkIn, checkOut, currency);
    if (liveStopRateCache.has(k)) out[id] = liveStopRateCache.get(k) ?? null;
    else todo.push(id);
  }
  const batches: string[][] = [];
  for (let i = 0; i < todo.length; i += 5) batches.push(todo.slice(i, i + 5));
  await Promise.all(
    batches.map(async (batch) => {
      try {
        const url =
          `${LIVE_HOTEL_RATES_URL}?hotel_ids=${encodeURIComponent(batch.join(','))}` +
          `&checkin=${encodeURIComponent(checkIn)}&checkout=${encodeURIComponent(checkOut)}` +
          `&adults=${adults}&currency=${encodeURIComponent(currency)}`;
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const data = await res.json();
        liveRatesCapped = data?.status === 'cap_reached';
        if (liveRatesCapped || !data?.rates) return;
        for (const id of batch) {
          const parsed = parseLiveRate(data.rates[id], currency, data.fetchedAt);
          liveStopRateCache.set(liveStopRateKey(id, checkIn, checkOut, currency), parsed);
          out[id] = parsed;
        }
      } catch {
        /* not remembered: asks again next time */
      }
    })
  );
  return out;
}

/** Fetch real-time multi-night hotel price from StayOdds live-hotel-rates edge function. */
export async function fetchLiveStopRate(
  nuiteeHotelId: string,
  checkIn: string,
  checkOut: string,
  currency: TripCurrencyCode,
  adults = 2,
  force = false
): Promise<LiveStopRate | null> {
  if (!nuiteeHotelId) return null;
  const k = liveStopRateKey(nuiteeHotelId, checkIn, checkOut, currency);
  if (!force && liveStopRateCache.has(k)) {
    return liveStopRateCache.get(k) ?? null;
  }
  try {
    const url =
      `${LIVE_HOTEL_RATES_URL}?hotel_ids=${encodeURIComponent(nuiteeHotelId)}` +
      `&checkin=${encodeURIComponent(checkIn)}&checkout=${encodeURIComponent(checkOut)}` +
      `&adults=${adults}&currency=${encodeURIComponent(currency)}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    // a failed lookup (busy service, network blip) is not remembered as "no price": the next tap tries again
    // (9 Dec 2026: Rate Scout showed nothing for the rest of the session after one bad answer)
    if (!res.ok) return null;
    const data = await res.json();
    // the service's daily allowance is used up ({"status":"cap_reached","rates":{}}, QA 12 Dec: Capella Bangkok said "No
    // live rooms returned" for 18-20 Dec): not "no rooms", and not remembered, so a later look asks again
    liveRatesCapped = data?.status === 'cap_reached';
    if (liveRatesCapped) return null;
    const parsed = parseLiveRate(data?.rates?.[nuiteeHotelId], currency, data?.fetchedAt);
    if (parsed) {
      liveStopRateCache.set(k, parsed);
      return parsed;
    }
    liveStopRateCache.set(k, null);
    return null;
  } catch {
    return null;
  }
}

export interface ScheduledStop {
  hotel: Hotel;
  stopNumber: number;
  nights: number;
  checkIn: string;
  checkOut: string;
  rangeLabel: string;
  nightlyRate: number | null;
  stopCost: number | null;
  liveRate?: LiveStopRate | null;
  isLive?: boolean;
}

export function computeTripSchedule(
  startDateIso: string,
  stops: Hotel[],
  nightsByHotel: Record<string, number>,
  rateByHotel: Record<string, number>,
  liveRatesByKey?: Record<string, LiveStopRate | null>,
  currency: TripCurrencyCode = 'GBP',
  fxRates: Record<TripCurrencyCode, number> = DEFAULT_USD_RATES,
  gapBefore?: Record<string, number>
): ScheduledStop[] {
  let cursor = startDateIso;
  return stops.map((hotel, idx) => {
    const nights = Math.max(1, nightsByHotel[hotel.id] ?? 3);
    const checkIn = idx ? addDaysIso(cursor, gapDays({ gapBefore }, hotel.id)) : cursor;
    const checkOut = addDaysIso(checkIn, nights);
    cursor = checkOut;
    const customRate = rateByHotel[hotel.id];
    const hasCustom = typeof customRate === 'number' && customRate > 0;
    const liveKey = hotel.nuiteeHotelId ? liveStopRateKey(hotel.nuiteeHotelId, checkIn, checkOut, currency) : '';
    const liveRate = liveKey && liveRatesByKey ? liveRatesByKey[liveKey] ?? null : null;
    const isLive = Boolean(!hasCustom && liveRate);
    const nightlyRate = hasCustom
      ? customRate
      : liveRate
      ? convertToUsd(liveRate.perNight, currency, fxRates)
      : parseIndicativeRate(hotel.priceRange);
    const stopCost = hasCustom
      ? customRate * nights
      : liveRate
      ? convertToUsd(liveRate.total, currency, fxRates)
      : nightlyRate != null
      ? nightlyRate * nights
      : null;
    return {
      hotel,
      stopNumber: idx + 1,
      nights,
      checkIn,
      checkOut,
      rangeLabel: `${formatShortDateIso(checkIn)} – ${formatShortDateIso(checkOut)}`,
      nightlyRate,
      stopCost,
      liveRate,
      isLive,
    };
  });
}

function icsEscape(s: string): string {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icsDate(iso: string): string {
  return iso.replace(/-/g, '');
}

/**
 * Generates an RFC 5545 `.ics` calendar string containing all hotel stays
 * (dates, address, StayOdds %, price estimate, link) plus transport legs between stops.
 */
export function generateTripIcs(opts: {
  tripName: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
  targetMonth?: number;
  currency?: TripCurrencyCode;
  fxRates?: Record<TripCurrencyCode, number>;
}): string {
  const { tripName, schedule, legsByPair, targetMonth, currency = 'GBP', fxRates = DEFAULT_USD_RATES } = opts;
  const fmt = (usd: number) => formatTripMoney(usd, currency, fxRates);
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StayOdds//Trip Builder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(tripName)}`,
  ];

  schedule.forEach((item, idx) => {
    const { hotel, stopNumber, nights, checkIn, checkOut, nightlyRate, stopCost } = item;
    const odds = computeStayOdds(hotel).greatStayOdds;
    const best = getBestMonths(hotel);
    const seasonNote = targetMonth
      ? isBestInMonth(hotel, targetMonth)
        ? 'Best Season ✓'
        : `Off-Peak (Best: ${best.shortLabel})`
      : `Best Months: ${best.shortLabel}`;
    const hotelUrl = `https://stayodds.com/stayodds/${encodeURIComponent(baseHotelId(hotel.id))}/`;

    const descParts = [
      `Trip: ${tripName} (Stop ${stopNumber} of ${schedule.length})`,
      `Stay: ${nights} night${nights === 1 ? '' : 's'} (${formatFullDateIso(checkIn)} – ${formatFullDateIso(checkOut)})`,
      odds != null ? `StayOdds: ${odds}%` : null,
      seasonNote,
      nightlyRate != null && stopCost != null
        ? `Estimated Rate (${currency}): ${fmt(nightlyRate)}/night · Total ~${fmt(stopCost)}`
        : hotel.priceRange
          ? `Indicative Rate: ${hotel.priceRange}`
          : null,
      `Breakdown & live prices: ${hotelUrl}`,
    ].filter(Boolean);

    lines.push(
      'BEGIN:VEVENT',
      `UID:stayodds-stop-${hotel.id}-${icsDate(checkIn)}@stayodds.com`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${icsDate(checkIn)}`,
      `DTEND;VALUE=DATE:${icsDate(checkOut)}`,
      `SUMMARY:${icsEscape(`🏨 ${hotel.name} (${nights}n)`)}`,
      `LOCATION:${icsEscape(`${hotel.name}, ${hotel.location}, ${hotel.country}`)}`,
      `DESCRIPTION:${icsEscape(descParts.join('\n'))}`,
      `URL:${hotelUrl}`,
      'END:VEVENT'
    );

    const next = schedule[idx + 1];
    if (next) {
      const leg = legsByPair[legPairKey(hotel.id, next.hotel.id)];
      const dist = distanceKmBetween(hotel, next.hotel);
      if (leg) {
        const modeObj = TRANSPORT_MODES.find((m) => m.key === leg.mode) || TRANSPORT_MODES[0];
        const legDesc = [
          `${modeObj.emoji} ${modeObj.label}: ${hotel.location} → ${next.hotel.location}`,
          leg.carrier ? `Carrier / Details: ${leg.carrier}` : null,
          leg.duration ? `Duration: ${leg.duration}` : null,
          dist != null ? `Distance: ~${fmtNum(dist)} km` : null,
          leg.cost ? `Estimated Cost (${currency}): ${fmt(leg.cost)}` : null,
          leg.notes ? `Notes: ${leg.notes}` : null,
        ].filter(Boolean);

        lines.push(
          'BEGIN:VEVENT',
          `UID:stayodds-leg-${hotel.id}-${next.hotel.id}-${icsDate(checkOut)}@stayodds.com`,
          `DTSTAMP:${nowStamp}`,
          `DTSTART;VALUE=DATE:${icsDate(checkOut)}`,
          `DTEND;VALUE=DATE:${icsDate(addDaysIso(checkOut, 1))}`,
          `SUMMARY:${icsEscape(`${modeObj.emoji} Transfer: ${hotel.location} → ${next.hotel.location}${leg.carrier ? ` (${leg.carrier})` : ''}`)}`,
          `DESCRIPTION:${icsEscape(legDesc.join('\n'))}`,
          'END:VEVENT'
        );
      }
    }
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function buildTripSummaryText(opts: {
  tripName: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
  currency?: TripCurrencyCode;
  fxRates?: Record<TripCurrencyCode, number>;
}): { text: string; compareUrl: string } {
  const { tripName, schedule, legsByPair, currency = 'GBP', fxRates = DEFAULT_USD_RATES } = opts;
  const fmt = (usd: number) => formatTripMoney(usd, currency, fxRates);
  const top = schedule.slice(0, 3).map((s) => s.hotel);
  const compareUrl =
    top.length === 1
      ? `https://stayodds.com/stayodds/${encodeURIComponent(baseHotelId(top[0].id))}/`
      : top.length >= 2
        ? `https://stayodds.com/?${top
            .map((h, i) => `${['a', 'b', 'c'][i]}=${encodeURIComponent(baseHotelId(h.id))}`)
            .join('&')}`
        : 'https://stayodds.com/';

  let hotelTotal = 0;
  let transportTotal = 0;
  const totalNights = schedule.reduce((s, x) => s + x.nights, 0);
  const lines: string[] = [
    `✈️ ${tripName.toUpperCase()} — StayOdds Itinerary (${currency})`,
    `${schedule.length} stops · ${totalNights} nights${schedule[0] ? ` · Starts ${formatFullDateIso(schedule[0].checkIn)}` : ''}`,
    '',
  ];

  schedule.forEach((item, idx) => {
    const odds = computeStayOdds(item.hotel).greatStayOdds;
    if (item.stopCost != null) hotelTotal += item.stopCost;
    lines.push(
      `STOP ${item.stopNumber}: ${item.hotel.name} (${item.hotel.location}, ${item.hotel.country})`,
      `  Dates: ${item.rangeLabel} (${item.nights} night${item.nights === 1 ? '' : 's'})`,
      `  StayOdds: ${odds != null ? `${odds}%` : '—'}${item.stopCost != null && item.nightlyRate != null ? ` · Est. ${fmt(item.stopCost)} (${fmt(item.nightlyRate)}/nt)` : ''}`,
      `  Link: https://stayodds.com/stayodds/${encodeURIComponent(baseHotelId(item.hotel.id))}/`
    );
    const next = schedule[idx + 1];
    if (next) {
      const leg = legsByPair[legPairKey(item.hotel.id, next.hotel.id)];
      const dist = distanceKmBetween(item.hotel, next.hotel);
      if (leg) {
        if (leg.cost) transportTotal += leg.cost;
        const m = TRANSPORT_MODES.find((x) => x.key === leg.mode) || TRANSPORT_MODES[0];
        lines.push(
          `  ↳ ${m.emoji} ${m.label}: ${[leg.carrier, leg.duration, dist != null ? `~${dist} km` : null, leg.cost ? fmt(leg.cost) : null].filter(Boolean).join(' · ')}`
        );
      } else if (dist != null) {
        lines.push(`  ↳ Transfer: ~${fmtNum(dist)} km to ${next.hotel.location}`);
      }
    }
    lines.push('');
  });

  if (hotelTotal > 0 || transportTotal > 0) {
    lines.push(
      `Estimated Total (${currency}): ${fmt(hotelTotal + transportTotal)}` +
        (transportTotal > 0 ? ` (Hotels ${fmt(hotelTotal)} + Transport ${fmt(transportTotal)})` : '')
    );
  }
  lines.push(`Compare on StayOdds: ${compareUrl}`);
  return { text: lines.join('\n'), compareUrl };
}

export async function exportTripToCalendarIcs(opts: {
  tripName: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
  targetMonth?: number;
  currency?: TripCurrencyCode;
  fxRates?: Record<TripCurrencyCode, number>;
}): Promise<boolean> {
  if (!opts.schedule.length) return false;
  lightImpact();
  const ics = generateTripIcs(opts);
  const slug = opts.tripName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
  const filename = `stayodds-${slug}.ics`;

  if (Platform.OS === 'web') {
    try {
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return true;
    } catch {
      return false;
    }
  }

  try {
    const file = new File(Paths.cache, filename);
    if (!file.exists) file.create();
    await file.write(ics);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/calendar',
        UTI: 'com.apple.ical.ics',
        dialogTitle: `Save ${opts.tripName} to Calendar`,
      });
      return true;
    }
    await Share.share({ title: `${opts.tripName}.ics`, message: ics });
    return true;
  } catch {
    return false;
  }
}

export async function exportTripItinerary(opts: {
  tripName: string;
  schedule: ScheduledStop[];
  legsByPair: Record<string, TransportLeg>;
  currency?: TripCurrencyCode;
  fxRates?: Record<TripCurrencyCode, number>;
}): Promise<boolean> {
  if (!opts.schedule.length) return false;
  lightImpact();
  const { text, compareUrl } = buildTripSummaryText(opts);
  await Clipboard.setStringAsync(text).catch(() => {});

  if (Platform.OS === 'web') {
    try {
      const slug = opts.tripName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `stayodds-${slug}-itinerary.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return true;
    } catch {
      return true;
    }
  }

  try {
    await Share.share({
      title: `${opts.tripName} — StayOdds Itinerary`,
      message: text,
      url: compareUrl,
    });
    return true;
  } catch {
    return true;
  }
}
