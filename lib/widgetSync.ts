import { guestsOrCritics } from './guestGap';
import { placeOf } from './priceYearMath';
import { flightPlusKey, legEnds } from './flightStatus';
import { flightNow } from './flightNow';
import { cardPlus } from './flightPlus';
import { widgetName as widgetHotelName, withWidgetNames } from './widgetName';
import Constants from 'expo-constants';
import { hotelForFilm } from './filmMatch';
import { atLeastVersion, nativeVersion } from './nativeVersion';
import { alreadyGiven, givenNote, photosToAsk, photosAsked, type PhotoJob, type PhotoNotes } from './widgetGiven';
import { BRAND } from './brand';
import { buildWatchExtras } from './watchExtras';
import { flagForCountry, flagForRegion } from './regionFlags';
import { autoLiveEnabled, onAutoLiveChange } from './liveSettings';
import { hotelMoment, stayCardTimes } from './stayCards';
import { baseHotelId, legFlights, orderedStopIds, type TransportLeg } from './tripExport';
import { getLanguage, t } from './i18n';
import { openFlightLink } from './openFlightLink';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { BRAND_LOGO_ASSETS, CARD_PHOTO_ASSETS } from './bundledMedia';
import { HOTEL_LOGO_ASSETS, type InlineLogo } from './hotelLogos';
import { FAINT_BRAND_LOGO_TINT, FAINT_HOTEL_LOGO_TINT } from './faintLogos';
import { flightLogoKeys } from './aircraft';
import { airportTown } from './legSlots';
import { countryName } from './regionFlags';
import { nextTripFirst, tripLeaves, localDay, plannedStart } from './pastTrips';
import { gapDays, tripDays } from './tripGaps';
import { farFlight, isPastTrip } from './tripOver';
import { AIRLINE_LOGO_ASSETS } from './airlineLogoAssets';
import { regionalKeyForPlace, regionalKeyNear } from './regionalPhotos';
import { REGIONAL_COUNTRY_KEYS } from './regionalPhotoAssets';
import { checkStarlinkStatus } from './flights';
import { distanceKm, findNearby, getLastLocation, refreshNearbyAlerts } from './nearby';
import { computeStayOdds, getVerifiedAwards } from './scoring';
import type { TripCollection } from './store';
import { awayFromHome, getHomeTimeZone, legTimes, placeLegTimes } from './homeTime';
import { airportTimeZone, nearestAirport, zoneShortName, airportByCode, airportCountry } from './airports';
import type { Hotel, VideoItem } from './types';
import type { WidgetFlightBoard } from './flightBoardWidget';
import { readAllTripMeta, stopWeather, tripStartDate, tripStopDates } from './packing';
import { usesFahrenheit } from './temperature';
import { fmtRoadKm, usesMiles } from './units';
import { allWatchedPrices, packingFor, passportFor, priceWatchFor, windowSeatFor, type WidgetPacking, type WidgetPassport, type WidgetPriceWatch, type WidgetWindowSeat } from './widgetExtras';

export const APP_GROUP_ID = 'group.com.stayodds.app';
export const WIDGET_SNAPSHOT_KEY = 'stayodds_widget_snapshot_v1';

/** Picture and brand details the widgets and Watch can show for a hotel (1.2.0+). */
export interface WidgetVisual {
  /** file name (without .jpg) of the hotel photo saved for the widgets in the App Group */
  imageKey?: string;
  /** bundled destination artwork when there is one: bali | maldives | bora_bora | seychelles */
  regionKey?: string;
  /** brand logo bundled with the widgets: logo_<slug>.png */
  logoKey?: string;
  brand?: string;
}

export interface WidgetTripStop extends WidgetVisual {
  id: string;
  name: string;
  location: string;
  country: string;
  stayOdds: number | null;
  nights: number;
  /** "10 Oct" */
  checkInLabel?: string;
  /** check-in date "YYYY-MM-DD" from the trip plan (reminders, Watch) */
  checkInISO?: string;
  /** for directions from the Watch and widgets */
  lat?: number;
  lng?: number;
  deepLink?: string;
}

export interface WidgetWeatherDay { date: string; hi: number; lo: number; code: number; rain: number; usual?: boolean }
export interface WidgetWeatherStop {
  id: string;
  place: string;
  hotel?: string;
  logoKey?: string;
  imageKey?: string;
  regionKey?: string;
  dates: string;
  checkIn: string;
  checkOut: string;
  days: WidgetWeatherDay[];
  sea?: number;
  deepLink?: string;
}
export interface WidgetTripWeather { tripName: string; fahrenheit?: boolean; stops: WidgetWeatherStop[]; deepLink?: string }

/** what the weather page opens with when a widget is tapped (it has no trip handed to it then) */
export const TRIP_WEATHER_LAST_KEY = 'stayodds_trip_weather_last_v1';

function isoPlus(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function shortDates(a: string, b: string): string {
  const f = (iso: string, month: boolean) => {
    const d = new Date(`${iso}T12:00:00Z`);
    const wd = d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
    const mo = d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
    return `${wd} ${d.getUTCDate()}${month ? ` ${mo}` : ''}`;
  };
  return `${f(a, a.slice(0, 7) !== b.slice(0, 7))} to ${f(b, true)}`;
}

/** the sea temperature near a stay in the next week (free Open-Meteo marine data; inland it has none) */
async function seaNear(lat: number, lng: number, from: string, to: string): Promise<number | undefined> {
  try {
    const r = await fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lng}&timezone=auto&start_date=${from}&end_date=${to}&hourly=sea_surface_temperature`);
    if (!r.ok) return undefined;
    const j = await r.json();
    const v = ((j?.hourly?.sea_surface_temperature as (number | null)[]) || []).filter((x): x is number => typeof x === 'number');
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : undefined;
  } catch {
    return undefined;
  }
}

let wxCache: { key: string; at: number; v: WidgetTripWeather | null } | null = null;

/** The next trip's weather, stop by stop, for the Trip weather widget. Cached for 3 hours (the forecast changes
 *  slowly, and Open-Meteo is free for us only within fair use). */
async function tripWeatherFor(trip: WidgetTripSnapshot | null): Promise<WidgetTripWeather | null> {
  if (!trip) return null;
  const today = new Date().toISOString().slice(0, 10);
  const stays = trip.stops
    .filter((st) => st.checkInISO && typeof st.lat === 'number' && typeof st.lng === 'number' && st.nights > 0)
    .map((st) => ({ st, checkIn: st.checkInISO as string, checkOut: isoPlus(st.checkInISO as string, st.nights) }))
    .filter((x) => x.checkOut > today)
    .slice(0, 5);
  if (!stays.length) return null;
  const key = JSON.stringify([trip.id, stays.map((x) => [x.st.id, x.checkIn, x.checkOut]), usesFahrenheit()]);
  if (wxCache && wxCache.key === key && Date.now() - wxCache.at < 3 * 3600000) return wxCache.v;
  const stops: WidgetWeatherStop[] = [];
  for (const { st, checkIn, checkOut } of stays) {
    const wx = await stopWeather(st.lat as number, st.lng as number, checkIn, checkOut).catch(() => null);
    if (!wx?.days.length) continue;
    const soon = checkIn <= isoPlus(today, 6);
    const sea = soon ? await seaNear(st.lat as number, st.lng as number, checkIn < today ? today : checkIn, isoPlus(checkIn < today ? today : checkIn, 2)) : undefined;
    stops.push({
      id: st.id,
      place: placeOf({ location: st.location || st.name, country: st.country || '' } as Parameters<typeof placeOf>[0]),
      hotel: st.name,
      logoKey: st.logoKey,
      imageKey: st.imageKey,
      regionKey: st.regionKey,
      dates: shortDates(checkIn, checkOut),
      checkIn,
      checkOut,
      days: wx.days.slice(0, 14).map((d) => ({ date: d.date, hi: Math.round(d.max * 10) / 10, lo: Math.round(d.min * 10) / 10, code: d.code, rain: Math.round(d.rain), ...(d.typical ? { usual: true } : null) })),
      ...(sea != null ? { sea } : null),
      deepLink: 'stayodds://trip-weather',
    });
  }
  const v = stops.length ? { tripName: trip.name, fahrenheit: usesFahrenheit(), stops, deepLink: 'stayodds://trip-weather' } : null;
  wxCache = { key, at: Date.now(), v };
  // the weather page opens on these when the widget is tapped
  try {
    await AsyncStorage.setItem(
      TRIP_WEATHER_LAST_KEY,
      JSON.stringify({
        title: trip.name,
        stops: stays.map(({ st, checkIn, checkOut }) => ({ key: `${st.id}-${checkIn}`, name: placeOf({ location: st.location || st.name, country: st.country || '' } as Parameters<typeof placeOf>[0]), lat: st.lat, lng: st.lng, checkIn, checkOut, hotel: st.name, hotelId: baseHotelId(st.id), brand: st.brand })),
      })
    );
  } catch {
    // fine
  }
  return v;
}

/** WMO weather code to an SF Symbol and words, as targets/widgets/StayOddsSnapshot.swift WxLook does */
function wxLook(code: number): { symbol: string; words: string } {
  if (code >= 95) return { symbol: 'cloud.bolt.rain.fill', words: 'Storms' };
  if (code === 85 || code === 86 || (code >= 71 && code <= 77)) return { symbol: 'cloud.snow.fill', words: 'Snow' };
  if (code === 65 || code === 82) return { symbol: 'cloud.heavyrain.fill', words: 'Heavy rain' };
  if (code >= 80 && code <= 81) return { symbol: 'cloud.sun.rain.fill', words: 'Showers' };
  if (code >= 61 && code <= 67) return { symbol: 'cloud.rain.fill', words: 'Rain' };
  if (code >= 51 && code <= 57) return { symbol: 'cloud.drizzle.fill', words: 'Drizzle' };
  if (code === 45 || code === 48) return { symbol: 'cloud.fog.fill', words: 'Fog' };
  if (code === 3) return { symbol: 'cloud.fill', words: 'Cloudy' };
  if (code === 2) return { symbol: 'cloud.sun.fill', words: 'Partly cloudy' };
  if (code === 1) return { symbol: 'sun.max.fill', words: 'Mostly sunny' };
  return { symbol: 'sun.max.fill', words: 'Sunny' };
}

/**
 * 1.4.2 (Oliver 14 Dec: weather on the Live Activities): the weather for the Lock Screen card, from the trip weather
 * the widgets already have (no extra lookups). A flight gets the weather where it lands on the day it lands; a hotel
 * gets today's at the hotel. Nothing when the trip weather doesn't cover it.
 */
export function liveWeatherFor(p: { mode: string; title?: string; hotelName?: string; toCity?: string; arriveAtMs?: number; targetTimestampMs?: number }): { wxTemp: string; wxSymbol: string; wxWords: string } | null {
  const tw = wxCache?.v;
  if (!tw?.stops.length) return null;
  const flight = p.mode === 'flight';
  const day = new Date(flight ? p.arriveAtMs ?? p.targetTimestampMs ?? Date.now() : Date.now()).toISOString().slice(0, 10);
  const norm = (x?: string) => (x || '').toLowerCase();
  const hotel = norm(p.hotelName || (flight ? '' : p.title));
  const stop =
    (hotel ? tw.stops.find((st) => norm(st.hotel) === hotel || (norm(st.hotel).length > 4 && hotel.includes(norm(st.hotel)))) : undefined) ??
    (flight ? tw.stops.find((st) => st.checkIn <= day && st.checkOut > day) ?? tw.stops.find((st) => st.checkIn >= day) : undefined) ??
    (p.toCity ? tw.stops.find((st) => norm(st.place).includes(norm(p.toCity))) : undefined);
  const d = stop?.days.find((x) => x.date === day) ?? (stop && !flight ? undefined : stop?.days[0]);
  if (!d || d.usual) return null;
  const hi = tw.fahrenheit ? d.hi * 9 / 5 + 32 : d.hi;
  const look = wxLook(d.code);
  return { wxTemp: `${Math.round(hi)}°`, wxSymbol: look.symbol, wxWords: look.words };
}

export interface WidgetTripSnapshot {
  id: string;
  name: string;
  targetMonth?: number;
  daysUntil: number | null;
  isUrgent: boolean; // true when <= 7 days (TimelineEntryRelevance = 100)
  stopCount: number;
  stops: WidgetTripStop[];
  deepLink: string;
  /** the trip's own average StayOdds (1.2.0+) */
  tripScore?: number | null;
  /** destination picture for the whole trip: the first stop's region or photo */
  regionKey?: string;
  imageKey?: string;
  /** the best-scoring StayOdds hotel in the first stop's country that is not already in the trip */
  topRated?: WidgetHotelSnapshot | null;
  startLabel?: string;
}

export interface WidgetHotelSnapshot extends WidgetVisual {
  id: string;
  name: string;
  location: string;
  country: string;
  stayOdds: number | null;
  guestScore: number | null;
  criticScore: number | null;
  gapDelta: number | null;
  /** left out when there is no gap: Android printed a JSON null as the word "null" (Oliver 22 Dec, Moxy Tromsø) */
  gapLabel?: string | null;
  awardLabel: string | null;
  deepLink: string;
  /** our own stay score when we stayed there, e.g. "24/25" */
  ourStay?: string | null;
  ourStay100?: number | null;
  /** where it is, for the comparison map widget (1.6.6); left out when we have no position */
  lat?: number;
  lng?: number;
}

export interface WidgetCompareSnapshot {
  a: WidgetHotelSnapshot;
  b: WidgetHotelSnapshot;
  /** which is closest to the airport, or the shorter flight, as on the Compare page (1.6.6 comparison map widget) */
  closest?: { id: string; label: string; detail: string };
}

export interface WidgetFilmSnapshot {
  id: string;
  title: string;
  hotelId?: string;
  hotelName?: string;
  stayOdds: number | null;
  publishedLabel?: string;
  deepLink: string;
}

export interface WidgetFlightSnapshot {
  /** the airline has cancelled it: no reminders to check in or head to the airport */
  cancelled?: boolean;
  id: string;
  /** minutes to drive from where the phone is to the departure airport (1.5.4: watches show it before take-off) */
  driveMinutes?: number;
  flightCode: string;
  route: string;
  fromCode?: string;
  /** the photo of the country it leaves from (N354) */
  fromRegionKey?: string;
  toCode?: string;
  duration?: string;
  departureEpochMs?: number;
  starlinkStatus?: 'live' | 'rolling_out' | 'none';
  starlinkBadge?: string;
  /** flight | seaplane | boat | train | transfer (1.2.0+) */
  mode?: string;
  /** "14:30", local time at departure, as written in the booking */
  departTime?: string;
  /** "Sat 10 Oct" */
  dateLabel?: string;
  seat?: string;
  terminal?: string;
  bookingRef?: string;
  /** local arrival at the destination, e.g. "17:00 +1d" (1.2.1+ widgets/Watch) */
  arriveLocal?: string;
  /** the same moment at home, e.g. "09:00 +1d" */
  arriveHome?: string;
  /** home short name, e.g. "UK" */
  homeName?: string;
  homeTz?: string;
  homeAway?: boolean;
  /** destination vs home, e.g. "+8h" */
  zoneDiff?: string;
  /** e.g. "Singapore" */
  arrivePlace?: string;
  /** N279: the photo of the country it lands in, for the Apple Watch */
  regionKey?: string;
  /** landing as a real moment, only when the times are real (not estimated): drives the landing alert */
  arrivalEpochMs?: number;
  /** "09:00" landing at home, no day marker, for the landing alert */
  arriveHomeHHMM?: string;
  /** N170: minutes late already in these times (live data or a delay entered on the phone) */
  arrivePlan?: string;
  delayMinutes?: number;
  /** live data has said how this flight is doing (N254): without it, no "On time" and no flight colour */
  liveKnown?: boolean;
  /** bundled native logos (airline_tg, aircraft_boeing) and the model "787-9" (1.3.0+ widgets, Watch, Android) */
  airlineLogoKey?: string;
  aircraftLogoKey?: string;
  aircraft?: string;
  /** N250: where the plane was last heard, its height and speed, while it is up */
  plane?: ReturnType<typeof import('./planePosition').heardForWidgets>;
  /** N361: past its time and still on the ground at this moment (ms) */
  downAt?: number;
  /** N367: what was heard of it and when (lib/flightFacts.ts), and where its two airports are */
  leftAt?: number;
  landedAt?: number;
  diverted?: true;
  divertedTo?: string;
  heardAt?: number;
  fromAt?: [number, number];
  toAt?: [number, number];
}

export interface StayOddsWidgetSnapshot {
  updatedAt: number;
  /** hotels pinned with "Pin to widget", newest first (they also head the shortlist) */
  pinnedIds?: string[];
  upcomingTrip: WidgetTripSnapshot | null;
  shortlist: WidgetHotelSnapshot[];
  latestFilm: WidgetFilmSnapshot | null;
  /** flight legs the user added to their next trip (Apple Watch Flights page + complication) */
  flights?: WidgetFlightSnapshot[];
  /** every leg with a mode: flights, seaplanes, boats, trains, transfers, in trip order (1.2.0+) */
  legs?: WidgetFlightSnapshot[];
  /** the two hotels last compared (1.2.0+) */
  compare?: WidgetCompareSnapshot | null;
  /** distances in miles (else km), for the comparison map widget (1.6.6) */
  miles?: boolean;
  /** top-scoring hotels near the user's last known position (1.2.0+) */
  nearby?: WidgetHotelSnapshot[];
  /** every trip of the user's own, soonest first, for flipping between trips on widgets and the Watch (1.2.1+) */
  trips?: WidgetTripSnapshot[];
  /** the next or current flight for the Flight board widget (1.3.5+, lib/flightBoardWidget.ts) */
  flightBoard?: WidgetFlightBoard | null;
  /** 1.4.2 Trip weather widget (iPhone, Watch, Android) */
  tripWeather?: WidgetTripWeather | null;
  /** 1.4.2 Passport widget: your flights this year */
  passport?: WidgetPassport | null;
  /** 1.7.0 Window seat widget: which side to sit on for the next flight */
  windowSeat?: WidgetWindowSeat | null;
  /** 1.4.2 Price watch widget: the watched or booked stay with news first */
  priceWatch?: WidgetPriceWatch | null;
  /** 1.4.2 Packing widget: your own trip starting soon, how much is packed */
  packing?: WidgetPacking | null;
  /** N149 (1.4.3): the same per trip, so each widget can be set to one trip with Edit Widget (iPhone) or the pencil
   * (Android); keyed by trip id. Older builds ignore them. */
  legsByTrip?: Record<string, WidgetFlightSnapshot[]>;
  flightBoardByTrip?: Record<string, WidgetFlightBoard | null>;
  tripWeatherByTrip?: Record<string, WidgetTripWeather | null>;
  packingByTrip?: Record<string, WidgetPacking | null>;
  /** N149: every watched or booked stay, for a Price watch widget set to one of them */
  priceWatches?: WidgetPriceWatch[];
  /** N152 (1.4.4): widgets the user made with Make a widget (lib/widgetMaker.ts), finished from today's data */
  customWidgets?: import('./widgetMaker').WidgetCustom[];
}

/** N149: builds 1.4.3 and later let each widget be set to a trip, hotel or watched stay */
function widgetsTakeChoices(): boolean {
  return atLeastVersion(1, 4, 3);
}

/** Same key the Trip Planner saves its plan under (components/TripsBuilderScreen.tsx). */
const TRIP_META_STORAGE_KEY = 'stayodds_trip_plan_meta_v2';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function legEpoch(date?: string, time?: string): number | undefined {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time && /^\d{1,2}:\d{2}$/.test(time) ? time.split(':').map(Number) : [12, 0];
  // the phone's own time zone: close enough for a countdown, and never shown as an exact time
  return new Date(y, mo - 1, d, h, mi).getTime();
}

function legDateLabel(date?: string): string | undefined {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const [y, mo, d] = date.split('-').map(Number);
  const dt = new Date(y, mo - 1, d);
  return `${DAY_NAMES[dt.getDay()]} ${d} ${MONTH_NAMES[mo - 1]}`;
}

type RawLeg = {
  mode?: string;
  carrier?: string;
  duration?: string;
  date?: string;
  departTime?: string;
  fromCode?: string;
  toCode?: string;
  arriveTime?: string;
  seat?: string;
  terminal?: string;
  bookingRef?: string;
  aircraft?: string;
};

const flightPhoto = (code?: string) => (require('./countryPhotos') as typeof import('./countryPhotos')).airportPhotoKey(code);

const spot = (code?: string): [number, number] | undefined => { const a = airportByCode(code); return a ? [a.lat, a.lng] : undefined; };

function toLegSnapshot(id: string, leg: RawLeg, fallbackRoute: string, homeZone?: string, fromZone?: string, toZone?: string): WidgetFlightSnapshot {
  // a boat or a car between two hotels has no airports: the hotels' own clocks
  const planned = homeZone ? placeLegTimes(leg, homeZone, fromZone, toZone) : null;
  // a known delay moves the widget's take-off and landing too: the in-air widget started its "lands in" timer at the
  // timetable time while BA803 sat at the gate 28 min late (Oliver 13 Dec). Saved answer only, no network here.
  let lt = planned;
  let cancelled = false;
  let heard: import('./flightFacts').HeardFacts = {};
  if (planned && (leg.mode === 'flight' || !leg.mode) && leg.carrier) {
    try {
      const fs = require('./flightStatus') as typeof import('./flightStatus');
      const live = fs.cachedLiveFlight(leg.carrier, leg.date, fs.legEnds(leg));
      if (live) lt = fs.applyLiveTimes(planned, live);
      const facts = require('./flightFacts') as typeof import('./flightFacts');
      if (live && lt?.depart) heard = facts.heardFacts(live, leg.fromCode, leg.toCode, lt.depart.getTime(), lt.arrive && !lt.estimated ? lt.arrive.getTime() : undefined);
      // a delay you have just typed in is news too: an older push must not take it away
      if (heard.heardAt) heard.heardAt = Math.max(heard.heardAt, fs.manualSetAt(leg.carrier, leg.date));
      cancelled = live?.flightStatus === 'cancelled';
    } catch {
      // keep the timetable
    }
  }
  const sl = checkStarlinkStatus(leg.mode === 'flight' ? leg.carrier : '');
  const label = { flight: 'Flight', seaplane: 'Seaplane', boat: 'Boat', train: 'Train', transfer: 'Transfer' }[leg.mode || 'flight'] || 'Transport';
  return {
    id,
    mode: leg.mode || 'flight',
    cancelled: cancelled || undefined,
    flightCode: leg.carrier || label,
    route: leg.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : fallbackRoute,
    fromCode: leg.fromCode || undefined,
    toCode: leg.toCode || undefined,
    // the checked length (a stored one the route can't have, e.g. 16h 50m for Reykjavik–London, is dropped)
    duration: (lt ? lt.durationLabel : leg.duration) || undefined,
    // the real moment, from the departure airport's own time zone when we know it
    departureEpochMs: lt?.depart ? lt.depart.getTime() : legEpoch(leg.date, leg.departTime),
    // an estimated landing (no flight time entered) is marked ≈ so it's never mistaken for the schedule
    arriveLocal: lt?.arriveLocal ? `${lt.estimated ? '≈' : ''}${lt.arriveLocal}` : undefined,
    // the timetable's landing, so the watch's colour in the air follows how late it lands
    arrivePlan: (lt as { liveKnown?: boolean } | null)?.liveKnown && !lt?.estimated ? ((lt as { arriveWas?: string }).arriveWas ?? lt?.arriveLocal)?.split(' ')[0] : undefined,
    arriveHome: lt?.arriveHome ? `${lt.estimated ? '≈' : ''}${lt.arriveHome}` : undefined,
    homeName: lt?.homeName,
    zoneDiff: lt?.diffLabel,
    // 1.5.3: the watch and widgets show home's clock live while away (Oliver 20 Dec)
    homeTz: homeZone || undefined,
    homeAway: homeZone ? awayFromHome(leg.fromCode, leg.toCode, homeZone) : undefined,
    arrivePlace: lt?.arrivePlace,
    // N354: the watch's flight box shows the start, then the sky, then the landing. The airport's own country, else its part of the world
    fromRegionKey: flightPhoto(leg.fromCode),
    regionKey: (() => {
      const own = flightPhoto(leg.toCode);
      if (own) return own;
      const to = airportByCode(leg.toCode);
      return to ? regionalKeyNear(to.lat, to.lng)?.replace(/-/g, '_') : undefined;
    })(),
    arrivalEpochMs: lt?.arrive && !lt.estimated ? lt.arrive.getTime() : undefined,
    arriveHomeHHMM: lt?.arriveHome ? lt.arriveHome.replace(/\s*[+-]\d+d$/, '') : undefined,
    // the new departure time when late, so the Watch's "Departs 09:20" says 09:50 like the phone (Oliver 18 Dec, BA612)
    departTime: (lt && (lt as { delayMin?: number }).delayMin && lt.departLocal ? lt.departLocal.split(' ')[0] : leg.departTime) || undefined,
    // N170: how late the phone already made these times, so a delay entered on the Watch isn't added twice
    delayMinutes: (lt as { delayMin?: number } | null)?.delayMin || undefined,
    liveKnown: (lt as { liveKnown?: boolean } | null)?.liveKnown || undefined,
    plane: (() => {
      const up = lt?.depart && lt.arrive && lt.depart.getTime() < Date.now() && lt.arrive.getTime() > Date.now();
      return up && (leg.mode || 'flight') === 'flight' ? (require('./planePosition') as typeof import('./planePosition')).heardForWidgets(leg.carrier) : undefined;
    })(),
    // N367: what was heard of it and when, as on the flight board
    ...heard,
    downAt: (lt?.depart && (leg.mode || 'flight') === 'flight' ? (require('./planePosition') as typeof import('./planePosition')).downForWidgets(leg.carrier, lt.depart.getTime()) : undefined) ?? heard.downAt,
    // for the Watch's own look at the plane once it is this flight's turn
    ...((leg.mode || 'flight') === 'flight' ? { fromAt: spot(leg.fromCode), toAt: spot(leg.toCode) } : {}),
    dateLabel: legDateLabel(leg.date),
    seat: leg.seat || undefined,
    terminal: leg.terminal || undefined,
    bookingRef: leg.bookingRef || undefined,
    starlinkStatus: sl.status,
    starlinkBadge: sl.badge || undefined,
    ...(leg.mode === 'flight' || !leg.mode ? flightLogoKeys(leg.carrier, leg.aircraft, (c) => !!AIRLINE_LOGO_ASSETS[c]) : {}),
  };
}

/** Every transport leg the user entered or imported for their next trip, in trip order. Nothing is invented. */
async function readTripLegs(tripId: string | undefined, hotelIds: string[], byId: Map<string, Hotel>): Promise<WidgetFlightSnapshot[]> {
  // the saved live times (delay, new landing) must be read before the legs are built: after a restart in the air the
  // cache was still empty, so the big trip widget used the timetable and said LANDED at 20:50 with BA803 still
  // flying to a 20:55 landing (Oliver 13 Dec)
  try {
    await (require('./flightStatus') as typeof import('./flightStatus')).warmLiveFlightCache();
  } catch {}
  if (!tripId) return [];
  const home = await getHomeTimeZone().catch(() => undefined);
  try {
    const raw = await AsyncStorage.getItem(TRIP_META_STORAGE_KEY);
    const meta = raw ? JSON.parse(raw)?.[tripId] : null;
    if (!meta) return [];
    const order: string[] = Array.isArray(meta.order) && meta.order.length
      ? orderedStopIds(hotelIds, meta.order)
      : hotelIds;
    const legs = meta.legsByPair || {};
    const out: WidgetFlightSnapshot[] = [];
    const first = order.length ? byId.get(baseHotelId(order[0])) : undefined;
    const last = order.length ? byId.get(baseHotelId(order[order.length - 1])) : undefined;
    // a journey's connections are their own rows (TOS to WAW, then WAW to LHR)
    const each = (id: string, leg: TransportLeg, label: string, a?: Hotel, b?: Hotel) =>
      legFlights(leg).forEach((f, i) => out.push(toLegSnapshot(i ? `${id}#${i}` : id, f, label, home, hotelZone(a), hotelZone(b))));
    if (meta.arrivalLeg && (first || !hotelIds.length)) each('arrival', meta.arrivalLeg, `→ ${first ? widgetCity(first.location, first.country) || first.country : airportTown(landingOf(meta))}`, undefined, first);
    for (let i = 0; i < order.length - 1; i++) {
      const leg = legs[`${order[i]}__${order[i + 1]}`];
      const from = byId.get(baseHotelId(order[i]));
      const to = byId.get(baseHotelId(order[i + 1]));
      if (!leg || !from || !to) continue;
      each(`${order[i]}__${order[i + 1]}`, leg, `${widgetCity(from.location, from.country) || from.country} → ${widgetCity(to.location, to.country) || to.country}`, from, to);
    }
    if (meta.departureLeg && (last || !hotelIds.length)) each('departure', meta.departureLeg, `${last ? widgetCity(last.location, last.country) || last.country : airportTown(legFlights(meta.departureLeg)[0]?.fromCode)} →`, last);
    return out.slice(0, 10);
  } catch {
    return [];
  }
}

export interface LiveActivityPayload {
  /** the timetable's take-off and landing, never moved by live news */
  schedDepartAtMs?: number;
  schedArriveAtMs?: number;
  /** 1.5.3: home's zone and short name, and whether the flight touches another clock (the live home clock) */
  homeTz?: string;
  homeName?: string;
  homeAway?: boolean;
  tripName: string;
  title: string;
  subtitle: string;
  flightCode?: string;
  mode: 'flight' | 'checkin';
  deepLink: string;
  stayOdds?: number | null;
  hasStarlink?: boolean;
  statusLabel?: string;
  targetTimestampMs: number;
  /** 1.3 builds: the flight path and the destination photo (older builds ignore these) */
  fromCode?: string;
  toCode?: string;
  fromCity?: string;
  toCity?: string;
  departTime?: string;
  arriveTime?: string;
  departAtMs?: number;
  arriveAtMs?: number;
  homeArrive?: string;
  /** the timetable's "12:55 at home", so a later landing moves it (BA612 18 Dec: card said 14:05 there but 12:55 at home) */
  homeArriveBase?: string;
  imageKey?: string;
  regionKey?: string;
  nights?: number;
  seat?: string;
  terminal?: string;
  /** N250: the plane's place, height, speed and more, as JSON text */
  plane?: string;
  gate?: string;
  /** 1.3: how you get to the hotel ('none' = a plain check-in card with the hotel photo) */
  arrival?: 'flight' | 'drive' | 'none';
  /** 1.4.2: the weather where you land / at the hotel today ("31°", an SF Symbol, "Showers") */
  wxTemp?: string;
  wxSymbol?: string;
  wxWords?: string;
  /** 1.3.0 C+: the hotel the flight takes you to, for the plate on the Lock Screen and the island */
  hotelName?: string;
  hotelLogoKey?: string;
  /** 1.3.0: bundled logos shown on the Lock Screen / Dynamic Island (airline_tg, aircraft_boeing) and the model */
  /** the destination hotel's country, for the island's flag (every country; the photo area only covers some) */
  destCountry?: string;
  airlineLogoKey?: string;
  aircraftLogoKey?: string;
  aircraft?: string;
  /** N84: the flight number and local date, so the Live Activity can be fed the live gate, delay and baggage belt */
  flightNumber?: string;
  flightDate?: string;
  /** N84 live flight facts (1.3.1+ builds draw them; older ones ignore them) */
  delayMinutes?: number;
  /** live data has said how this flight is doing (N254): without it the card says "Scheduled", never "On time" */
  liveKnown?: boolean;
  departNew?: string;
  arriveNew?: string;
  baggage?: string;
  arriveTerminal?: string;
  cancelled?: boolean;
}

export interface MaterialYouPalette {
  accent: string;
  accentSoft: string;
  surfaceLight: string;
  surfaceDark: string;
  accentDark: string;
}

type NativeBridge = {
  syncSnapshot?: (json: string, appGroup: string) => Promise<void> | void;
  cacheWidgetImages?: (jobsJson: string, appGroup: string) => Promise<number>;
  /** 1.3.0 build 31+: cacheWidgetImages also copies file:// photos from the app's own bundle */
  cachesLocalImages?: () => boolean;
  saveHotelCatalog?: (json: string, appGroup: string) => Promise<boolean>;
  startLiveActivity?: (payload: Record<string, unknown>) => Promise<boolean>;
  /** 1.3 builds: change the running Live Activity in place */
  updateLiveActivity?: (payload: Record<string, unknown>) => Promise<boolean>;
  endLiveActivity?: () => Promise<boolean>;
  indexSpotlight?: (hotelsJson: string) => Promise<number>;
  getMaterialYouPalette?: () => Promise<MaterialYouPalette | null>;
  /** N139 (Android builds after 1.3.9): the app on a Pixel Fold's outer screen while it's open */
  rearDisplayStatus?: () => Promise<'available' | 'active' | 'unavailable'>;
  startRearDisplay?: () => Promise<boolean>;
  stopRearDisplay?: () => void;
  startLiveFlightNotification?: (payload: Record<string, unknown>) => Promise<boolean>;
  /** replaces all StayOdds check-in reminders with this list (1.2.1+ builds) */
  scheduleReminders?: (json: string) => Promise<number>;
  endLiveFlightNotification?: () => Promise<boolean>;
};

function getNativeBridge(): NativeBridge | null {
  try {
    // Lazy-require so Expo Go & older OTA binaries without the v1.1 native module never crash.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as NativeBridge | null;
  } catch {
    return null;
  }
}

function estimateDaysUntilMonth(targetMonth?: number): number | null {
  if (!targetMonth || targetMonth < 1 || targetMonth > 12) return null;
  const now = new Date();
  let year = now.getFullYear();
  // Target the 1st of the target month; if already passed, roll to next year
  let target = new Date(year, targetMonth - 1, 1);
  if (target.getTime() < now.getTime() - 24 * 60 * 60 * 1000) {
    target = new Date(year + 1, targetMonth - 1, 1);
  }
  return Math.max(0, Math.ceil((target.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
}

const BRAND_SLUGS: Record<string, string> = {
  'four seasons': 'four-seasons', 'ritz-carlton': 'ritz-carlton', 'the ritz-carlton': 'ritz-carlton', 'st. regis': 'st-regis',
  'st regis': 'st-regis', 'the luxury collection': 'the-luxury-collection', 'luxury collection': 'the-luxury-collection',
  'one&only': 'oneandonly', 'w hotels': 'w-hotels', 'six senses': 'six-senses', 'mandarin oriental': 'mandarin-oriental',
  'park hyatt': 'park-hyatt', 'the peninsula': 'the-peninsula', 'peninsula': 'the-peninsula', 'banyan tree': 'banyan-tree',
  'waldorf astoria': 'waldorf-astoria', 'auberge': 'auberge-resorts', 'auberge resorts collection': 'auberge-resorts',
};

const BRAND_ALIASES: Record<string, string> = {
  taj: 'taj-hotels', 'the oberoi': 'oberoi', 'oberoi hotels and resorts': 'oberoi', bulgari: 'bulgari-hotels',
  'leading hotels': 'leading-hotels-of-the-world', lhw: 'leading-hotels-of-the-world', 'ghm': 'leading-hotels-of-the-world',
  slh: 'small-luxury-hotels', 'small luxury hotels of the world': 'small-luxury-hotels', 'one and only': 'oneandonly', 'oneandonly': 'oneandonly',
  'relais and chateaux': 'relais-and-chateaux', 'relais and châteaux': 'relais-and-chateaux', 'the ritz-carlton': 'ritz-carlton', 'ritz-carlton': 'ritz-carlton',
  'sandals resorts': 'sandals-beaches', sandals: 'sandals-beaches', courtyard: 'courtyard-by-marriott', nobu: 'nobu-hotels', 'como hotels': 'como',
  'capella hotels': 'capella', 'la réserve': 'la-reserve', 'la reserve': 'la-reserve', 'montage hotels': 'montage', 'the house collective': 'swire-house-collective',
  'lxr hotels and resorts': 'lxr-hotels-and-resorts', lxr: 'lxr-hotels-and-resorts', 'andbeyond': 'andbeyond', atlantis: 'kerzner-atlantis',
  'the excellence collection': 'excellence-collection', 'excellence group': 'excellence-collection', 'maybourne group': 'maybourne',
  'auberge resorts': 'auberge-resorts-collection', auberge: 'auberge-resorts-collection', 'cheval blanc': 'cheval-blanc', 'conrad hotels': 'conrad',
  'preferred hotels and resorts': 'preferred-hotels', 'hoshino resorts': 'hoshinoya', 'grand hyatt': 'grand-hyatt', 'hyatt place': 'hyatt-place',
  hyatt: 'world-of-hyatt', 'hyatt zilara': 'hyatt-zilara', 'hyatt ziva': 'hyatt-ziva', 'unbound collection': 'unbound-collection',
  'marriott hotels': 'marriott-bonvoy', marriott: 'marriott-bonvoy', 'luxury collection': 'the-luxury-collection', 'marriott luxury collection': 'the-luxury-collection',
  moxy: 'moxy', 'aloft hotels': 'aloft', 'hilton garden inn': 'hilton-garden-inn', 'le méridien': 'le-meridien', 'nayara resorts': 'nayara',
  'the langham': 'langham', 'sofitel legend': 'sofitel', peninsula: 'the-peninsula', 'vignette collection (ihg)': 'vignette-collection',
  'rosewood hotels and resorts': 'rosewood', 'rosewood hotels': 'rosewood', 'six senses': 'six-senses', edition: 'edition', 'st. regis': 'st-regis',
  'park hyatt': 'park-hyatt', alila: 'alila', 'waldorf astoria': 'waldorf-astoria', regent: 'regent', intercontinental: 'intercontinental',
  kimpton: 'kimpton', patina: 'patina', raffles: 'raffles', 'design hotels': 'design-hotels', belmond: 'belmond',
  wynn: 'wynn-resorts', 'bürgenstock': 'burgenstock', 'hoteles xcaret': 'grupo-xcaret', 'chablé hotels': 'chable-hotels', 'chable hotels': 'chable-hotels',
  fairfield: 'fairfield-by-marriott', 'fairfield by marriott': 'fairfield-by-marriott', secrets: 'secrets-resorts', 'impression by secrets': 'secrets-resorts',
  'curio collection': 'curio-collection', aloft: 'aloft', 'beaches resorts': 'sandals-beaches', 'four seasons yachts': 'four-seasons',
  'club med': 'club-med', ikos: 'ikos-resorts', elewana: 'elewana-collection', wilderness: 'wilderness-safaris', sani: 'sani-resort', martinhal: 'martinhal',
  // 6 Dec 2026 (no missing logos): brand strings in the data -> the logo file of that brand
  'viceroy hotels': 'viceroy', 'zoëtry wellness and spa resorts': 'zoetry', 'zoetry wellness and spa resorts': 'zoetry', dreams: 'dreams-resorts',
  karisma: 'karisma-hotels-and-resorts', centara: 'centara-hotels-and-resorts', 'ac hotels by marriott': 'ac-hotels', 'doubletree by hilton': 'doubletree',
  'ramada by wyndham': 'ramada', 'residence inn by marriott': 'residence-inn', 'towneplace suites by marriott': 'towneplace-suites', trs: 'trs-hotels',
  fusion: 'fusion-resorts', 'mövenpick': 'movenpick', movenpick: 'movenpick', 'design hotels / marriott': 'design-hotels', 'marriott / jw': 'jw-marriott', 'belmond / lvmh': 'belmond',
  'aman / janu': 'janu', 'thon hotels': 'thon', 'lindner hotels': 'lindner', 'pullman hotels': 'pullman', 'the unbound collection by hyatt': 'unbound-collection',
};

function plainSlug(s: string): string {
  return s.replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * Brand name → logo file. Tries the name as written, known aliases, then each part of "Group / Brand" names
 * (the brand itself first), with and without words like "Hotels", "Resorts", "The".
 */
function slugBrand(name: string): string {
  const lower = name.trim().toLowerCase().replace(/&/g, 'and');
  const direct = BRAND_SLUGS[name.trim().toLowerCase()] || BRAND_SLUGS[lower] || BRAND_ALIASES[lower];
  if (direct && BRAND_LOGO_ASSETS[direct]) return direct;
  const parts = [lower, ...lower.split('/').map((x) => x.trim()).reverse()];
  for (const part of parts) {
    const p = part.replace(/\(.*?\)/g, '').trim();
    const variants = [p, p.replace(/^the\s+/, ''), p.replace(/\s+(hotels?|resorts?|group|collection)(\s+and\s+resorts?)?$/, ''), p.replace(/^the\s+/, '').replace(/\s+(hotels?|resorts?|group)(\s+and\s+resorts?)?$/, '')];
    for (const v of variants) {
      const a = BRAND_ALIASES[v] || BRAND_SLUGS[v];
      if (a && BRAND_LOGO_ASSETS[a]) return a;
      const sl = plainSlug(v);
      if (BRAND_LOGO_ASSETS[sl]) return sl;
      if (BRAND_LOGO_ASSETS[`${sl}-hotels`]) return `${sl}-hotels`;
    }
  }
  return direct || plainSlug(lower);
}

/** the same for every spelling of one brand ("EDITION", "EDITION Hotels", "Marriott / EDITION"), so it is counted once */
export function brandKey(brand: string): string {
  return slugBrand(brand);
}

/**
 * The hotel's bundled logo (app-side), or null when we don't have one: its own logo first when we have it
 * (independents and one-off hotels, HOTEL_LOGO_ASSETS, same files as stayodds.com), else its brand's logo.
 */
export function brandLogoSource(
  brand?: string | null,
  hotelId?: string | null,
  sharp = true,
): number | InlineLogo | { uri: string; width: number; height: number } | null {
  // the sharp 720x240 copy when we have one (callers pass hotelLogoPlaceholder() so the bundled one shows at once);
  // map pins pass sharp=false: they are captured as a picture once, at a size where the bundled logo is already crisp
  if (sharp && hotelId) {
    const hd = hotelLogoSharp(hotelId);
    if (hd) return hd;
  }
  if (hotelId && HOTEL_LOGO_ASSETS[hotelId]) return HOTEL_LOGO_ASSETS[hotelId];
  if (!brand) return null;
  return BRAND_LOGO_ASSETS[slugBrand(brand)] ?? null;
}

/** Brand logos that come drawn on a solid coloured box (measured, 29 Dec 2026), and that colour. */
const BOXED_BRAND_LOGOS: Record<string, string> = {
  'exclusive-collection': '#251F21',
  iberostar: '#002855',
  'the-shilla': '#412D2F',
  'siro-kerzner': '#263838',
  mgallery: '#00101D',
  'swire-house-collective': '#010101',
};
export function boxedLogoColour(brand?: string | null, hotelId?: string | null): string | undefined {
  if (!brand || (hotelId && (HOTEL_LOGO_ASSETS[hotelId] || hotelLogoSharp(hotelId)))) return undefined;
  return BOXED_BRAND_LOGOS[slugBrand(brand)];
}

/**
 * A deeper shade of the logo's own colour when it reads faint on a white plate (lib/faintLogos.ts, measured by
 * scripts/find-faint-logos.js), for the logo brandLogoSource() picks: the hotel's own, else its brand's.
 */
export function faintLogoTint(brand?: string | null, hotelId?: string | null): string | undefined {
  if (hotelId && HOTEL_LOGO_ASSETS[hotelId]) return FAINT_HOTEL_LOGO_TINT[hotelId];
  return brand ? FAINT_BRAND_LOGO_TINT[slugBrand(brand)] : undefined;
}

/**
 * The hotel's own logo at its sharpest: a 720x240 copy on stayodds.com (kept in the phone's disk cache after the first
 * view) when we have one, else the bundled logo. Pair it with hotelLogoPlaceholder() so the bundled logo shows at once.
 */
export function hotelLogoSharp(hotelId?: string | null): { uri: string; width: number; height: number } | null {
  const l = hotelId ? HOTEL_LOGO_ASSETS[hotelId] : undefined;
  if (!l?.hd) return null;
  return { uri: `https://stayodds.com/assets/hotel-logos-hd/${hotelId}.png`, width: l.hd[0], height: l.hd[1] };
}

/** The bundled (inline) hotel logo, shown instantly while the sharp copy loads or when offline. */
export function hotelLogoPlaceholder(hotelId?: string | null): InlineLogo | undefined {
  return hotelId ? HOTEL_LOGO_ASSETS[hotelId] : undefined;
}

/** N66: true when this native build carries each hotel's own logo in the widgets, CarPlay, Live Activity and Watch. */
export function hotelLogosInWidgets(): boolean {
  const bridge = getNativeBridge() as { hotelLogosV1?: () => boolean } | null;
  return typeof bridge?.hotelLogosV1 === 'function';
}

/**
 * Logo bundled with the widgets (same files as the app), or nothing: the hotel's own logo first (logo_h_<id>, from the
 * N66 build on), else its brand's logo.
 */
export function widgetLogoKey(brand?: string | null, hotelId?: string | null): string | undefined {
  if (hotelId && HOTEL_LOGO_ASSETS[hotelId] && hotelLogosInWidgets()) return `logo_h_${hotelId.replace(/-/g, '_')}`;
  if (!brand) return undefined;
  const slug = slugBrand(brand);
  return BRAND_LOGO_ASSETS[slug] ? `logo_${slug.replace(/-/g, '_')}` : undefined;
}

/** Bundled destination artwork for the four places the widgets ship pictures of. */
export function widgetRegionKey(h: Pick<Hotel, 'country' | 'location' | 'region'>): string | undefined {
  const hay = `${h.location} ${h.country}`.toLowerCase();
  if (/\bbali\b|ubud|uluwatu|seminyak|nusa dua|canggu|jimbaran|sanur/.test(hay)) return 'bali';
  if (/maldives/.test(hay)) return 'maldives';
  if (/bora bora|french polynesia|tahiti|moorea/.test(hay)) return 'bora_bora';
  if (/seychelles/.test(hay)) return 'seychelles';
  // 1.3.0+: every other destination has its own bundled photo in the widgets, Watch and Android (region_<key>.jpg)
  return regionalKeyForPlace(h.country, h.region).replace(/-/g, '_');
}

export function widgetImageKey(id: string): string {
  return `h_${id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 70)}`;
}

/** The hotel's photo bundled in the app, as a local file:// path (null when it has none or it can't be read). */
async function bundledPhotoFile(id: string): Promise<string | null> {
  const mod = CARD_PHOTO_ASSETS[id];
  if (!mod) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Asset } = require('expo-asset');
    const a = Asset.fromModule(mod);
    if (!a.localUri) await a.downloadAsync();
    const uri: string | null = a.localUri ?? null;
    return uri && uri.startsWith('file://') ? uri : null;
  } catch {
    return null;
  }
}

/** Asks photo services for a larger copy, so widget and Watch photos stay sharp. */
function sharpen(url: string): string {
  return url
    .replace(/=w\d+-h\d+(-[a-z-]+)?$/i, '=w1400-h1000$1')
    .replace(/([?&])w=\d{2,3}(?=&|$)/, '$1w=1400')
    .replace(/([?&])width=\d{2,3}(?=&|$)/, '$1width=1400');
}

/** The best photo of the hotel itself for widgets: the site's card photo, the hotel's gallery, then its thumbnail. */
/** True when the hotel has a real photo of its own (bundled in the app or online), not a placeholder. */
function hasOwnPhoto(h: Hotel): boolean {
  return Boolean(CARD_PHOTO_ASSETS[h.id]) || widgetPhotoUrl(h) != null;
}

export function widgetPhotoUrl(h: Hotel): string | null {
  if (CARD_PHOTO_ASSETS[h.id]) return `https://uncharteditinerary.com/assets/card-photos/${h.id}.webp`;
  const thumb = typeof h.thumbnail === 'string' ? h.thumbnail : '';
  if (thumb.startsWith('https') && !thumb.includes('/placeholders/')) return sharpen(thumb);
  const g = (h.gallery ?? []).find((u) => typeof u === 'string' && u.startsWith('https'));
  return g ? sharpen(g) : null;
}

/**
 * The watch's copy of a hotel photo: the same source as the widgets' (the site's card photo, else the hotel's own
 * gallery or thumbnail), asked for at about 800 px wide rather than 1400, since a watch never shows more than 454 px.
 */
export function watchPhotoUrl(h: Hotel): string | null {
  const url = widgetPhotoUrl(h);
  if (!url) return null;
  return url
    .replace(/=w\d+-h\d+(-[a-z-]+)?$/i, '=w800-h600$1')
    .replace(/([?&])w=1400(?=&|$)/, '$1w=800')
    .replace(/([?&])width=1400(?=&|$)/, '$1width=800');
}

/**
 * Wear OS watch photos: every object in the snapshot with an `imageKey` (trip stops, trips, shortlist, nearby,
 * compare, top-rated, flight board, trip weather stops, made widgets) gets `photoUrl` beside it. Only hotels that have
 * a photo of their own have an imageKey, so the watch never shows another hotel's photo; with no photo it draws the
 * destination's bundled picture or the dark StayOdds card.
 */
function addWatchPhotoUrls(snapshot: StayOddsWidgetSnapshot, hotels: Hotel[]): void {
  const byKey = new Map<string, Hotel>();
  for (const h of hotels) byKey.set(widgetImageKey(h.id), h);
  const urls = new Map<string, string | null>();
  const seen = new Set<object>();
  const walk = (v: unknown, depth: number): void => {
    if (!v || typeof v !== 'object' || depth > 8 || seen.has(v as object)) return;
    seen.add(v as object);
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    const o = v as Record<string, unknown>;
    const key = o.imageKey;
    if (typeof key === 'string' && key && o.photoUrl === undefined) {
      if (!urls.has(key)) {
        const h = byKey.get(key);
        urls.set(key, h ? watchPhotoUrl(h) : null);
      }
      const url = urls.get(key);
      if (url) o.photoUrl = url;
    }
    for (const k of Object.keys(o)) if (k !== 'watchExtras') walk(o[k], depth + 1);
  };
  try {
    walk(snapshot, 0);
  } catch {
    // the watch falls back to the destination's picture
  }
}

/**
 * Widgets have one short line for the place: just the town or city ("Chao Phraya River, Bangkok" → "Bangkok"),
 * and nothing when that is the country itself (Singapore), so the line reads "Bangkok, Thailand" (Oliver 4 Dec).
 */
export function widgetCity(location: string, country: string): string {
  // a city that is a country: "Civic District" told nobody it was Singapore (Oliver's lock screen, 28 Dec 2026)
  if (/^(Singapore|Hong Kong|Macau|Monaco)$/.test(country)) return '';
  const last = (location || '').split(/[,/]/).map((x) => x.trim()).filter(Boolean).pop() || '';
  return last.toLowerCase() === (country || '').trim().toLowerCase() ? '' : last;
}

/** The hotel's own name for the widgets (lib/widgetName.ts); the app and website keep the full name. */
export const widgetName = (name: string, location?: string): string => widgetHotelName(name || '', location);

export function visualFor(h: Hotel): WidgetVisual {
  return {
    // a photo key only when the hotel has a photo of its own; otherwise the widgets, Watch, CarPlay and Live Activities
    // fall to its country's or region's bundled photo, never another hotel's or a stand-in beach (Oliver 4 Dec)
    imageKey: hasOwnPhoto(h) ? widgetImageKey(h.id) : undefined,
    regionKey: widgetRegionKey(h),
    logoKey: widgetLogoKey(h.brand, h.id),
    brand: h.brand || undefined,
  };
}

// A ranking needs its list's name: "No. 2 in the World" on its own made Capella Bangkok (The World's 50 Best
// Hotels) and Baros Maldives (Travel + Leisure) both look like the world's No. 2 (Oliver 10 Dec)
function widgetAwardLabel(a: { awardBody?: string | null; label?: string | null } | undefined): string | null {
  if (!a) return null;
  const body = String(a.awardBody || '');
  const label = String(a.label || '');
  const rank = label.match(/No\.\s*(\d+)/i)?.[1];
  if (rank && /50\s*best/i.test(body)) return `No. ${rank} · World's 50 Best Hotels`;
  if (rank && /travel\s*\+\s*leisure/i.test(body)) return `No. ${rank} · T+L World's Best`;
  if (rank && body && !label.toLowerCase().includes(body.toLowerCase())) return `${label.replace(/\s*\(\d{4}\)\s*$/, '')} · ${body}`;
  return label || body || null;
}

function hotelSnapshot(h: Hotel): WidgetHotelSnapshot {
  const odds = computeStayOdds(h);
  const awards = getVerifiedAwards(h);
  const gap = guestsOrCritics(odds.guest100, odds.critic100);
  // who scores it higher, in words a glance can read: "-15 Gap" read as a mistake on the Pixel widget (Oliver 9 Dec)
  const gapLabel = gap ? (gap.who === 'guests' ? `${t('Guests')} +${gap.by}` : gap.who === 'critics' ? `${t('Critics')} +${gap.by}` : t('Critics agree')) : null;
  return {
    id: h.id,
    name: widgetName(h.name, h.location),
    location: widgetCity(h.location, h.country),
    country: h.country,
    stayOdds: odds.greatStayOdds,
    guestScore: odds.guest100 ?? null,
    criticScore: odds.critic100 ?? null,
    gapDelta: gap ? (gap.who === 'critics' ? -gap.by : gap.by) : null,
    gapLabel: gapLabel ?? undefined,
    awardLabel: widgetAwardLabel(awards[0]),
    deepLink: `stayodds://hotel/${encodeURIComponent(h.id)}`,
    ourStay: odds.personalScore25 != null ? `${odds.personalScore25}/${odds.personalScoreMax || 25}` : null,
    ourStay100: odds.ours100 ?? null,
    ...(Number.isFinite(h.lat) && Number.isFinite(h.lng) && (h.lat || h.lng) ? { lat: h.lat, lng: h.lng } : {}),
    ...visualFor(h),
  };
}

/** The comparison map's second line, the same answer as the card on the Compare page. */
function compareClosest(a: Hotel, b: Hotel): WidgetCompareSnapshot['closest'] {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { instantRows } = require('./compareNearby') as typeof import('./compareNearby');
    const hs = [a, b];
    if (hs.some((h) => !Number.isFinite(h.lat) || !Number.isFinite(h.lng) || (!h.lat && !h.lng))) return undefined;
    const row = instantRows(hs)[0];
    if (!row || row.closest.length !== 1) return undefined;
    const w = row.closest[0];
    const m = row.minutes?.[w];
    const km = row.km[w];
    if (m != null) return { id: hs[w].id, label: 'Shorter flight from home', detail: m % 60 ? `about ${Math.floor(m / 60)}h ${m % 60}m` : `about ${m / 60}h` };
    return km != null ? { id: hs[w].id, label: 'Closest to the airport', detail: fmtRoadKm(km) } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * a trip that is only a flight so far: where it lands (Oliver, 29 Dec 2026: a flight to Mexico tomorrow, and the trip widget
 * still counted to the Bangkok trip that had hotels). Its name, its days and the country's photo; no hotel is made up.
 */
function landingOf(m: { arrivalLeg?: TransportLeg } | null | undefined): string | undefined {
  return legFlights(m?.arrivalLeg).at(-1)?.toCode || undefined;
}

function buildTripSnapshot(trip: TripCollection, hotels: Hotel[], byId: Map<string, Hotel>, landing?: string): WidgetTripSnapshot {
  const daysUntil = estimateDaysUntilMonth(trip.targetMonth);
  const stops: WidgetTripStop[] = trip.hotelIds
    .slice(0, 6)
    .map((hid) => byId.get(hid))
    .filter((h): h is Hotel => Boolean(h))
    .map((h) => ({
      id: h.id,
      name: widgetName(h.name, h.location),
      location: widgetCity(h.location, h.country),
      country: h.country,
      stayOdds: computeStayOdds(h).greatStayOdds,
      nights: 3,
      lat: typeof h.lat === 'number' ? h.lat : undefined,
      lng: typeof h.lng === 'number' ? h.lng : undefined,
      deepLink: `stayodds://hotel/${encodeURIComponent(h.id)}`,
      ...visualFor(h),
    }));
  const iso = !stops.length && landing ? airportCountry(landing) : null;
  const land = iso ? countryName(iso) : undefined;
  const at = land ? airportByCode(landing) : null;
  // that country's own photo, else the nearest place we know: never a photo of somewhere else
  const landKey = !land ? undefined : REGIONAL_COUNTRY_KEYS[land] ? widgetRegionKey({ country: land, location: airportTown(landing), region: '' }) : regionalKeyNear(at?.lat, at?.lng)?.replace(/-/g, '_');
  const scored = stops.map((s) => s.stayOdds).filter((v): v is number => typeof v === 'number');
  const firstStopHotel = stops[0] ? byId.get(stops[0].id) : undefined;
  let topRated: WidgetHotelSnapshot | null = null;
  if (firstStopHotel) {
    const inTrip = new Set(trip.hotelIds);
    let best: Hotel | undefined;
    let bestScore = -1;
    for (const h of hotels) {
      if (inTrip.has(h.id) || h.country !== firstStopHotel.country) continue;
      const sc = computeStayOdds(h).greatStayOdds ?? -1;
      if (sc > bestScore) {
        best = h;
        bestScore = sc;
      }
    }
    if (best) topRated = hotelSnapshot(best);
  }
  return {
    tripScore: scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null,
    regionKey: stops[0]?.regionKey ?? landKey,
    imageKey: stops[0]?.imageKey,
    topRated,
    id: trip.id,
    name: trip.name,
    targetMonth: trip.targetMonth,
    daysUntil,
    isUrgent: daysUntil != null && daysUntil <= 7,
    // the town you land in is the one stop until there are hotels
    stopCount: trip.hotelIds.length || (land ? 1 : 0),
    stops,
    deepLink: 'stayodds://trips',
  };
}

export function buildWidgetSnapshot(args: {
  hotels: Hotel[];
  shortlist: string[];
  tripCollections: TripCollection[];
  videos: VideoItem[];
  compareIds?: string[];
  /** trips with no hotel but a flight: the airport they land at, by trip id */
  landings?: Record<string, string>;
}): StayOddsWidgetSnapshot {
  const landings = args.landings ?? {};
  const shows = (t: TripCollection) => t.hotelIds.length > 0 || !!landings[t.id];
  const { hotels, shortlist, tripCollections, videos } = args;
  const byId = new Map<string, Hotel>();
  for (const h of hotels) byId.set(h.id, h);

  // 1. Next upcoming trip (and every other trip, for flipping on widgets and the Watch)
  // the built-in example trip is not the user's own trip, so widgets, Siri and the Watch never show it as "your next trip"
  const ownTrips = tripCollections.filter((t) => t.id !== 'trip_showcase_asia_maldives');
  // ...but with no trip of your own yet, the Trip widget shows the demo trip (with its hotel photos) instead of an
  // empty "Plan a Trip" (Oliver 4 Dec). Only here: it never joins `trips`, so no check-in reminders for it.
  const showcase = tripCollections.find((t) => t.id === 'trip_showcase_asia_maldives' && t.hotelIds.length > 0);
  const firstTrip = ownTrips.find(shows) ?? showcase ?? ownTrips[0];
  const upcomingTrip: WidgetTripSnapshot | null = firstTrip ? buildTripSnapshot(firstTrip, hotels, byId, landings[firstTrip.id]) : null;
  const trips = ownTrips
    .filter(shows)
    .slice(0, 6)
    .map((t) => buildTripSnapshot(t, hotels, byId, landings[t.id]));

  // 2. Top 5 shortlisted hotels (fall back to top StayOdds hotels if shortlist is empty)
  const shortlistHotels: Hotel[] = [];
  for (const id of shortlist) {
    const h = byId.get(id);
    if (h) shortlistHotels.push(h);
    if (shortlistHotels.length >= 8) break; // up to 5 pinned + saved hotels, each choosable per widget
  }
  if (shortlistHotels.length === 0 && hotels.length > 0) {
    const topFallback = [...hotels]
      .filter((h) => (h.verifiedGuest?.licensed?.normalized100 ?? 0) >= 92)
      .slice(0, 5);
    shortlistHotels.push(...topFallback);
  }

  const mappedShortlist: WidgetHotelSnapshot[] = shortlistHotels.map(hotelSnapshot);

  // 2b. The two hotels last compared
  let compare: WidgetCompareSnapshot | null = null;
  const [ca, cb] = args.compareIds ?? [];
  const ha = ca ? byId.get(ca) : undefined;
  const hb = cb ? byId.get(cb) : undefined;
  if (ha && hb && ha.id !== hb.id) compare = { a: hotelSnapshot(ha), b: hotelSnapshot(hb), closest: compareClosest(ha, hb) };

  // 3. Latest filmed review
  let latestFilm: WidgetFilmSnapshot | null = null;
  const firstVideo = videos[0];
  if (firstVideo) {
    const linkedHotel = hotelForFilm(firstVideo, hotels);
    latestFilm = {
      id: firstVideo.id,
      title: firstVideo.title,
      hotelId: linkedHotel?.id,
      hotelName: linkedHotel?.name,
      stayOdds: linkedHotel ? computeStayOdds(linkedHotel).greatStayOdds : null,
      publishedLabel: firstVideo.publishedDate?.slice(0, 10),
      deepLink: linkedHotel ? `stayodds://hotel/${encodeURIComponent(linkedHotel.id)}` : 'stayodds://watch',
    };
  }

  return {
    updatedAt: Date.now(),
    miles: usesMiles(),
    upcomingTrip,
    trips,
    shortlist: mappedShortlist,
    latestFilm,
    compare,
  };
}

let lastReminderHash = '';

/**
 * Check-in reminders: 3 days before (10:00) and 2 days before (15:00, i.e. 48 hours before a usual check-in)
 * each planned stay, using only the dates in the user's own trip plan. Older app builds simply skip this.
 */
async function scheduleCheckinReminders(trips: WidgetTripSnapshot[], flights: WidgetFlightSnapshot[] = []): Promise<void> {
  const bridge = getNativeBridge();
  if (!bridge?.scheduleReminders) return;
  const now = Date.now();
  /** `flight`: which flight it is about and what it counts from, so Android can move it with a delay while the app is closed (N352) */
  const list: { id: string; title: string; body: string; fireAtMs: number; url: string; flight?: { from?: string; to?: string; dep: number; land?: 1; off: number; clock?: string; home?: string } }[] = [];
  for (const trip of trips) {
    for (const st of trip.stops) {
      if (!st.checkInISO) continue;
      const [y, mo, d] = st.checkInISO.split('-').map(Number);
      const at = (days: number, hour: number) => new Date(y, mo - 1, d - days, hour, 0).getTime();
      const score = typeof st.stayOdds === 'number' ? ` (${st.stayOdds}% StayOdds)` : '';
      const url = st.deepLink || 'stayodds://trips';
      const day = new Intl.DateTimeFormat(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${st.checkInISO}T12:00:00Z`));
      const a = at(3, 10);
      if (a > now) list.push({ id: `ci3-${trip.id}-${st.id}`, title: t('3 days to {name}', { name: st.name }), body: `${t('Check-in {date}', { date: day })}${score}. ${t('Tap for directions, times and your plan.')}`, fireAtMs: a, url });
      const b = at(2, 15);
      if (b > now) list.push({ id: `ci2-${trip.id}-${st.id}`, title: t('48 hours to {name}', { name: st.name }), body: `${t('Check-in {date}', { date: day })} · ${st.location}. ${t('Time to check your transfer.')}`, fireAtMs: b, url });
      // check-in day, 08:30 (the phone's own clock, so it's morning wherever you wake up)
      const d0 = at(0, 8) + 30 * 60000;
      if (d0 > now) list.push({ id: `ci0-${trip.id}-${st.id}`, title: t('Check-in day: {name}', { name: st.name }), body: `${t("Today's the day")}${score}. ${t('Tap for directions and your plan.')}`, fireAtMs: d0, url });
    }
  }
  // flights with a real departure time entered: online check-in (most airlines open it about 24h before) and time to
  // head to the airport. Ids start with "ci" so the native side replaces them along with the hotel ones.
  for (const f of flights) {
    if (f.mode && f.mode !== 'flight') continue;
    if (!f.departureEpochMs || !f.departTime || f.cancelled) continue;
    const route = f.route || '';
    const code = f.flightCode || t('Your flight');
    const url = 'stayodds://trips';
    const about = { from: f.fromCode, to: f.toCode, dep: f.departureEpochMs };
    const c = f.departureEpochMs - 24 * 3600000;
    if (c > now) list.push({ id: `ciF24-${f.id}`, title: t('{flight}: online check-in should be open', { flight: code }), body: t('{route} departs {time} tomorrow. Most airlines open check-in 24 hours before, so check yours and pick your seat.', { route, time: f.departTime }), fireAtMs: c, url, flight: { ...about, off: -24 * 3600000, clock: f.departTime } });
    // landing: the local time and the time back home, the moment you touch down
    if (f.arrivalEpochMs && f.arrivalEpochMs > now) {
      const local = (f.arriveLocal || '').replace(/\s*[+-]\d+d$/, '');
      const place = f.arrivePlace || (f.route || '').split('→').pop()?.trim() || '';
      const home = f.arriveHomeHHMM && f.homeName ? t("It's {time} back home ({place}).", { time: f.arriveHomeHHMM, place: f.homeName }) : '';
      list.push({
        id: `ciFL-${f.id}`,
        // set hours ahead by the planned time: a late plane is still in the air, so it never says "landed" (1 Jan 2027)
        title: [place || code, local && t('{time} local time', { time: local })].filter(Boolean).join(' · '),
        body: `${t('{flight} was due to land now.', { flight: code })} ${home} ${t('Have a great trip!')}`.replace(/\s+/g, ' ').trim(),
        fireAtMs: f.arrivalEpochMs,
        url,
        flight: { ...about, land: 1, off: 0, clock: local || undefined, home: f.arriveHomeHHMM || undefined },
      });
    }
    const g = f.departureEpochMs - 4 * 3600000;
    if (g > now) list.push({ id: `ciF4-${f.id}`, title: t('{flight} leaves in 4 hours', { flight: code }), body: `${route} · ${f.departTime}${f.terminal ? ` · ${t('Terminal {n}', { n: f.terminal })}` : ''}. ${t('Time to head to the airport.')}`, fireAtMs: g, url, flight: { ...about, off: -4 * 3600000, clock: f.departTime } });
  }
  list.sort((x, y) => x.fireAtMs - y.fireAtMs);
  const json = JSON.stringify(list.slice(0, 40)); // iOS keeps at most 64 pending
  if (json === lastReminderHash) return;
  lastReminderHash = json;
  await bridge.scheduleReminders(json).catch(() => 0);
}

let lastPayloadHash = '';
const GIVEN_KEY = 'stayodds_widget_given_v1';
const PHOTOS_KEY = 'stayodds_widget_photos_v1';
let savingPhotos: Promise<void> = Promise.resolve();
/** hotel photos for the widgets, each asked for once a fortnight: the phone redraws every widget when one is saved */
function savePhotosOnce(jobs: PhotoJob[], save: (list: PhotoJob[]) => Promise<number>): Promise<void> {
  savingPhotos = savingPhotos.then(async () => {
    const notes = JSON.parse((await AsyncStorage.getItem(PHOTOS_KEY).catch(() => null)) || '{}') as PhotoNotes;
    const ask = photosToAsk(jobs, notes, Date.now());
    if (!ask.length) return;
    const saved = await save(ask);
    await AsyncStorage.setItem(PHOTOS_KEY, JSON.stringify(photosAsked(ask, saved, notes, Date.now())));
  }).catch(() => undefined);
  return savingPhotos;
}
let syncRuns = 0;
let syncWritten = 0;
let lastArgs: Parameters<typeof syncWidgetsAndWatch>[0] | null = null;

/** Re-sends the widget / Watch snapshot after the Trip Planner saves a change (dates, flights). */
export const WIDGET_PIN_KEY = 'stayodds_widget_pinned_hotel_v1';
const MAX_PINNED = 5;

/** Hotels pinned with "Pin to widget", newest first (any hotel, no trip needed). */
export async function pinnedWidgetHotels(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_PIN_KEY);
    if (!raw) return [];
    if (raw.startsWith('[')) return (JSON.parse(raw) as unknown[]).filter((x): x is string => typeof x === 'string');
    return [raw]; // 1 pinned hotel saved by the first version
  } catch {
    return [];
  }
}

/** Pins a hotel (up to 5) so it heads the Hotel Score widgets; each widget can show a different pinned hotel. */
export async function pinHotelToWidget(hotelId: string): Promise<void> {
  const list = [hotelId, ...(await pinnedWidgetHotels()).filter((x) => x !== hotelId)].slice(0, MAX_PINNED);
  try {
    await AsyncStorage.setItem(WIDGET_PIN_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  resyncWidgetsAndWatch();
}

export async function unpinHotelFromWidget(hotelId: string): Promise<void> {
  const list = (await pinnedWidgetHotels()).filter((x) => x !== hotelId);
  try {
    await AsyncStorage.setItem(WIDGET_PIN_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  resyncWidgetsAndWatch();
}

/** Short name, bundled brand logo key and StayOdds % of a hotel the app has loaded (for the Live Activity plate). */
/** the clock at a hotel, from the airport nearest to it */
const hotelZone = (h?: { lat?: number | null; lng?: number | null } | null): string | undefined => {
  if (typeof h?.lat !== 'number' || typeof h.lng !== 'number') return undefined;
  return airportTimeZone(nearestAirport(h.lat, h.lng, 400)?.code) || undefined;
};

export function hotelBrief(id?: string): { name: string; logoKey?: string; stayOdds: number | null; country?: string; city?: string; zone?: string } | null {
  if (!id || !lastArgs) return null;
  const h = lastArgs.hotels.find((x) => x.id === id);
  if (!h) return null;
  return { name: h.name.split(/[,(—–]/)[0].trim(), logoKey: widgetLogoKey(h.brand, h.id), stayOdds: computeStayOdds(h).greatStayOdds ?? null, country: h.country || undefined, city: widgetCity(h.location, h.country) || undefined, zone: hotelZone(h) };
}

let lastResolveData: import('./widgetMaker').ResolveData | null = null;

/** drive minutes from where the phone is to each departure airport, cached 30 min per airport and rough place */
const driveCache = new Map<string, { at: number; min: number | null }>();
async function airportDriveMinutes(
  legsByTrip: Record<string, WidgetFlightSnapshot[]>,
  here: { lat: number; lng: number } | null | undefined
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  if (!here) return out;
  const now = Date.now();
  const codes = new Set<string>();
  for (const legs of Object.values(legsByTrip)) {
    for (const l of legs ?? []) {
      if ((l.mode ?? 'flight') === 'flight' && l.fromCode && l.departureEpochMs && l.departureEpochMs > now && l.departureEpochMs - now < 3 * 86400000) codes.add(l.fromCode);
    }
  }
  if (!codes.size) return out;
  const { airportByCode } = require('./airports') as typeof import('./airports');
  const { fetchDirections } = require('./directionsRoute') as typeof import('./directionsRoute');
  for (const code of codes) {
    const ap = airportByCode(code);
    if (!ap) continue;
    const key = `${code}|${here.lat.toFixed(2)},${here.lng.toFixed(2)}`;
    const hit = driveCache.get(key);
    if (hit && now - hit.at < 30 * 60000) {
      if (hit.min != null) out[code] = hit.min;
      continue;
    }
    const km = distanceKm(here, { lat: ap.lat, lng: ap.lng });
    if (km > 250 || km < 3) continue;
    const r = await fetchDirections(here, { lat: ap.lat, lng: ap.lng }, 'drive', ap.name).catch(() => null);
    const min = r && r.seconds > 0 ? Math.ceil(r.seconds / 60) : null;
    driveCache.set(key, { at: now, min });
    if (min != null) out[code] = min;
  }
  return out;
}
/** N152: a made widget as it will look, from the data of the last widget sync (Make a widget's live preview) */
export function previewCustomWidget(r: import('./widgetMaker').WidgetRecipe): import('./widgetMaker').WidgetCustom | null {
  if (!lastResolveData) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const maker = require('./widgetMaker') as typeof import('./widgetMaker');
    return inLanguage(maker.resolveCustomWidgets([r], lastResolveData))[0] ?? null;
  } catch {
    return null;
  }
}

/** a made widget's own words in the app's language (names, codes and numbers stay as they are) */
type MadeWidget = import('./widgetMaker').WidgetCustom;
function inLanguage(list: MadeWidget[]): MadeWidget[] {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getLanguage, t, tr } = require('./i18n') as typeof import('./i18n');
  if (getLanguage() === 'en') return list;
  const say = (s: string): string => {
    const n = /^(\d+) (of|to go)(?: (\d+))?$/.exec(s);
    if (n) return n[2] === 'of' ? t('{0} of {1}', { 0: n[1], 1: n[3] ?? '' }) : t('{0} to go', { 0: n[1] });
    return tr(s.replace(/^about (?=\d)/, '~'));
  };
  const tile = <T extends { label: string; value: string; detail?: string }>(x: T): T => ({ ...x, label: say(x.label), value: say(x.value), ...(x.detail ? { detail: say(x.detail) } : {}) });
  return list.map((w) => ({ ...w, ...(w.subtitle ? { subtitle: say(w.subtitle) } : {}), ...(w.hero ? { hero: tile(w.hero) } : {}), tiles: w.tiles.map(tile) }));
}

export function resyncWidgetsAndWatch(): void {
  if (lastArgs) void syncWidgetsAndWatch(lastArgs);
}

let flightBoardWatching = false;
/**
 * The Flight board widget's flight. Loaded lazily (flightBoardWidget -> demoTrip -> widgetSync is a cycle). The first
 * call also re-syncs when the flight demo changes stage and when the app comes back to the front, so new live times,
 * gate and belt reach the widget.
 */
async function flightBoardFor(snapshot: StayOddsWidgetSnapshot): Promise<WidgetFlightBoard | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fb = require('./flightBoardWidget') as typeof import('./flightBoardWidget');
    if (!flightBoardWatching) {
      flightBoardWatching = true;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('./demoTrip') as typeof import('./demoTrip')).onDemoLiveChange(() => resyncWidgetsAndWatch());
      AppState.addEventListener('change', (st) => {
        if (st === 'active') resyncWidgetsAndWatch();
      });
    }
    const withPhoto = new Set<string>([...(snapshot.upcomingTrip?.stops ?? []).map((s) => s.id), ...snapshot.shortlist.map((h) => h.id)]);
    return await fb.buildFlightBoard(hotelBrief, (id) => (id && withPhoto.has(id) ? widgetImageKey(id) : undefined));
  } catch {
    return null;
  }
}
let spotlightIndexedCount = 0;
let catalogSaved = false;

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Uses the Trip Planner's own stop order, nights and start date, so widgets match the app exactly. */
async function applyTripPlan(trip: WidgetTripSnapshot | null, tripId?: string): Promise<void> {
  if (!trip || !tripId) return;
  try {
    const raw = await AsyncStorage.getItem(TRIP_META_STORAGE_KEY);
    const meta = raw ? JSON.parse(raw)?.[tripId] : null;
    if (!meta) return;
    const order: string[] = Array.isArray(meta.order) ? meta.order : [];
    if (order.length) {
      const pos = (id: string) => {
        const i = order.indexOf(id);
        return i < 0 ? 999 : i;
      };
      trip.stops.sort((a, b) => pos(a.id) - pos(b.id));
    }
    const nights: Record<string, number> = meta.nightsByHotel || {};
    for (const st of trip.stops) st.nights = Math.max(1, nights[st.id] ?? 3);
    const first = plannedStart(meta);
    if (first) {
      const [y, mo, d] = first.split('-').map(Number);
      const start = new Date(y, mo - 1, d);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const days = Math.round((start.getTime() - today.getTime()) / 86400000);
      if (days >= 0) {
        // the day you leave home, so the trip and its flight say the same (a night flight said 19 days, its trip 20)
        const leaves = tripLeaves(meta);
        const [ly, lm, ld] = leaves.split('-').map(Number);
        const off = Math.round((start.getTime() - new Date(ly, lm - 1, ld).getTime()) / 86400000);
        trip.daysUntil = Math.max(0, days - off);
        trip.isUrgent = trip.daysUntil <= 7;
      } else {
        // started already: "now" while it lasts, no countdown once it's over (20 Dec watch sim: a trip under way showed
        // "In 346 days", the month guess rolled on to next December)
        const total = tripDays(meta, trip.stops.map((st) => st.id));
        trip.daysUntil = -days <= Math.max(1, total) ? 0 : null;
        trip.isUrgent = trip.daysUntil === 0;
      }
      const [sy, sm, sd] = tripLeaves(meta).split('-').map(Number);
      trip.startLabel = `${sd} ${MONTH_SHORT[sm - 1]} ${sy}`;
      let cursor = start;
      for (const [i, st] of trip.stops.entries()) {
        if (i) cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + gapDays(meta, st.id));
        st.checkInLabel = `${cursor.getDate()} ${MONTH_SHORT[cursor.getMonth()]}`;
        st.checkInISO = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
        cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + st.nights);
      }
    }
    // a trip with no hotel keeps the photo of the country it flies to
    if (trip.stops.length) {
      trip.regionKey = trip.stops[0].regionKey;
      trip.imageKey = trip.stops[0].imageKey;
    }
  } catch {
    // keep the plain snapshot
  }
}

/** flights of trips with no hotel yet, among the next trip's own legs (the Watch's list and Next leg) */
async function addLooseFlights(snapshot: StayOddsWidgetSnapshot, ordered: TripCollection[]): Promise<void> {
  try {
    const metaAll = (await readAllTripMeta().catch(() => ({}))) as Record<string, { arrivalLeg?: TransportLeg; departureLeg?: TransportLeg; legsByPair?: Record<string, TransportLeg> } | undefined>;
    const home = await getHomeTimeZone().catch(() => undefined);
    const extra: WidgetFlightSnapshot[] = [];
    const same = (x: WidgetFlightSnapshot, l: WidgetFlightSnapshot) => x.flightCode === l.flightCode && x.departureEpochMs === l.departureEpochMs;
    for (const c of ordered) {
      if (c.hotelIds.length || c.id === snapshot.upcomingTrip?.id || c.id === 'trip_showcase_asia_maldives') continue;
      const m = metaAll[c.id];
      const saved = [m?.arrivalLeg, ...Object.values(m?.legsByPair ?? {}), m?.departureLeg].flatMap((x) => legFlights(x));
      for (const [n, f] of saved.entries()) {
        // its own id: every trip calls its first flight "arrival"
        const l = toLegSnapshot(`${c.id}:${n}`, f, c.name, home);
        const over = l.arrivalEpochMs ?? (l.departureEpochMs != null ? l.departureEpochMs + 20 * 3600_000 : 0);
        if (over > Date.now() && ![...(snapshot.legs ?? []), ...extra].some((x) => same(x, l))) extra.push(l);
      }
      if (extra.length >= 6) break;
    }
    if (extra.length) {
      const at = (l: WidgetFlightSnapshot) => l.departureEpochMs ?? Number.MAX_SAFE_INTEGER;
      extra.sort((x, y) => at(x) - at(y));
      // before the first leg that leaves later, so a trip's own order stays as it is
      const legs = [...(snapshot.legs ?? [])];
      for (const l of extra.slice(0, 6)) {
        const i = legs.findIndex((x) => at(x) > at(l));
        legs.splice(i < 0 ? legs.length : i, 0, l);
      }
      snapshot.legs = legs;
      snapshot.flights = legs.filter((l) => l.mode === 'flight').slice(0, 6);
    }
  } catch {
    // the trip's own flights stand
  }
}

/** what the widgets and the watch were last given */
let lastSent: StayOddsWidgetSnapshot | null = null;
const LAST_SENT_KEY = 'stayodds_widget_last_v1';
/** a question to the internet that takes too long keeps the answer from before */
const within = <T,>(ms: number, ask: Promise<T>, before: T): Promise<T> => Promise.race([ask.catch(() => before), new Promise<T>((r) => setTimeout(() => r(before), ms))]);

/**
 * The next trip, its legs and the next flight at once, before the weather, prices and drive times are asked for: those took 13
 * seconds, and a phone locked before that kept the flight before on its widgets and watch (Oliver, 1 Jan 2027).
 */
async function sendPlanFirst(snapshot: StayOddsWidgetSnapshot, ordered: TripCollection[], run: number): Promise<void> {
  const bridge = getNativeBridge();
  if (!bridge?.syncSnapshot) return;
  lastSent ??= JSON.parse((await AsyncStorage.getItem(LAST_SENT_KEY).catch(() => null)) || 'null');
  const old = lastSent;
  if (!old) return;
  const { buildFlightBoard } = require('./flightBoardWidget') as typeof import('./flightBoardWidget');
  const plan = { ...snapshot, legs: [...(snapshot.legs ?? [])], flights: [...(snapshot.flights ?? [])] };
  await addLooseFlights(plan, ordered);
  const board = await buildFlightBoard(hotelBrief, () => undefined, undefined, true).catch(() => null);
  const gist = (s: StayOddsWidgetSnapshot, b: WidgetFlightBoard | null | undefined) =>
    JSON.stringify([s.upcomingTrip?.id, s.upcomingTrip?.startLabel, (s.upcomingTrip?.stops ?? []).map((x) => [x.id, x.checkInISO, x.nights]), // when it lands, too: a landing time you set waited 14 seconds for the weather and prices (Oliver's plus and minus, 1 Jan 2027)
      (s.legs ?? []).map((l) => [l.flightCode, l.route, l.departureEpochMs, l.arrivalEpochMs, l.cancelled]), b?.id, b?.departEpochMs, b?.arriveEpochMs, b?.cancelled]);
  const named = withWidgetNames(plan);
  if (gist(named, board) === gist(old, old.flightBoard) || run < syncWritten) return;
  const same = old.upcomingTrip?.id === named.upcomingTrip?.id, id = named.upcomingTrip?.id;
  const next = withWidgetNames({
    ...old,
    ...Object.fromEntries(Object.entries(named).filter(([, v]) => v !== undefined)),
    // the same flight: its new times, with the photo that was already fetched for it
    flightBoard: board && board.id === old.flightBoard?.id ? { ...board, imageKey: board.imageKey ?? old.flightBoard.imageKey } : board,
    tripWeather: same ? old.tripWeather : (id ? old.tripWeatherByTrip?.[id] : null) ?? null,
    packing: same ? old.packing : (id ? old.packingByTrip?.[id] : null) ?? null,
    legsByTrip: id && old.legsByTrip ? { ...old.legsByTrip, [id]: named.legs ?? [] } : old.legsByTrip,
    flightBoardByTrip: id && old.flightBoardByTrip && board ? { ...old.flightBoardByTrip, [id]: board } : old.flightBoardByTrip,
  } as StayOddsWidgetSnapshot);
  lastPayloadHash = '';
  await AsyncStorage.removeItem(GIVEN_KEY).catch(() => undefined);
  await bridge.syncSnapshot(JSON.stringify(next), APP_GROUP_ID);
}

/** the trip whose flight is in the air or leaves within 12 hours */
function tripFlying(trips: TripCollection[], metaAll: Record<string, import('./tripExport').TripPlanMeta>): TripCollection | null {
  const { allTripLegs } = require('./tripExport') as typeof import('./tripExport');
  const { isDemoLeg } = require('./demoTrip') as typeof import('./demoTrip');
  const fs = require('./flightStatus') as typeof import('./flightStatus');
  const all = trips.flatMap((c) => (metaAll?.[c.id] ? allTripLegs(metaAll[c.id]) : []).flatMap((leg) => {
    if (leg.mode !== 'flight' || !leg.date || !leg.departTime || isDemoLeg(leg)) return [];
    const lt = fs.applyLiveTimes(legTimes(leg, 'Europe/London'), fs.cachedLiveFlight(leg.carrier, leg.date, fs.legEnds(leg)));
    const at = lt.depart?.getTime();
    return at ? [{ trip: c, at, lands: lt.arrive?.getTime() ?? at + 4 * 3600000 }] : [];
  }));
  const f = flightNow(all);
  return f && f.lands > Date.now() && f.at - Date.now() < 12 * 3600000 ? f.trip : null;
}

export async function syncWidgetsAndWatch(args: {
  hotels: Hotel[];
  shortlist: string[];
  tripCollections: TripCollection[];
  videos: VideoItem[];
  compareIds?: string[];
}): Promise<void> {
  if (Platform.OS === 'web') return;
  // the hotels are still loading: a trip without its stays and flights would stand on the widgets for a moment
  if (!args.hotels.length) return;
  const run = ++syncRuns;
  try {
    lastArgs = args;
    void saveAllStays(args).catch(() => undefined);
    (require('./liveFlight') as typeof import('./liveFlight')).cardsAfterChange();
    // widgets, Watch and Siri show the trip coming up next (by its start date), not the newest trip
    let ordered = args.tripCollections;
    const landings: Record<string, string> = {};
    try {
      const raw = await AsyncStorage.getItem(TRIP_META_STORAGE_KEY);
      const metaAll = raw ? JSON.parse(raw) : {};
      ordered = nextTripFirst(args.tripCollections, metaAll, localDay(), farFlight);
      // a flight in the air, or leaving within 12 hours, brings its trip to the front, over one that has landed (1 Jan 2027)
      const flying = tripFlying(ordered, metaAll);
      if (flying) ordered = [flying, ...ordered.filter((c) => c !== flying)];
      for (const c of args.tripCollections) {
        const at = c.hotelIds.length || isPastTrip(c, metaAll[c.id]) ? undefined : landingOf(metaAll[c.id]);
        if (at) landings[c.id] = at;
      }
    } catch {
      ordered = args.tripCollections;
    }
    // a hotel pinned with "Pin to widget" goes first, so the Hotel Score widget (and the Watch) show it
    let shortlist = args.shortlist;
    const pinned = await pinnedWidgetHotels();
    if (pinned.length) shortlist = [...pinned, ...args.shortlist.filter((x) => !pinned.includes(x))];
    const snapshot = buildWidgetSnapshot({ ...args, shortlist, tripCollections: ordered, landings });
    if (pinned.length) snapshot.pinnedIds = pinned;
    if (snapshot.upcomingTrip) {
      const byId = new Map(args.hotels.map((h) => [h.id, h] as const));
      const trip = args.tripCollections.find((t) => t.id === snapshot.upcomingTrip!.id);
      await applyTripPlan(snapshot.upcomingTrip, trip?.id);
      snapshot.legs = await readTripLegs(trip?.id, trip?.hotelIds ?? [], byId);
      snapshot.flights = snapshot.legs.filter((l) => l.mode === 'flight').slice(0, 6);
    }
    for (const t of snapshot.trips ?? []) await applyTripPlan(t, t.id);
    await sendPlanFirst(snapshot, ordered, run).catch(() => undefined);
    void scheduleCheckinReminders(snapshot.trips ?? [], snapshot.legs ?? []);
    // best odds near the last place StayOdds saw the user (Watch, Near Me widget fallback)
    const here = await getLastLocation();
    if (here) {
      snapshot.nearby = findNearby(args.hotels, here, 5).map((n) => hotelSnapshot(n.hotel));
    }
    // all asked at once, none for longer than 6 seconds; what does not answer keeps what it said before (1 Jan 2027)
    const homeZone = await getHomeTimeZone();
    const was = lastSent?.upcomingTrip?.id === snapshot.upcomingTrip?.id ? lastSent : null;
    const quickBoard = (require('./flightBoardWidget') as typeof import('./flightBoardWidget')).buildFlightBoard(hotelBrief, () => undefined, undefined, true).catch(() => null);
    [snapshot.flightBoard, snapshot.tripWeather, snapshot.passport, snapshot.windowSeat, snapshot.priceWatch, snapshot.packing] = await Promise.all([
      // 1.3.5 Flight board widget: the next or current flight with live times, gate, belt and the hotel it goes to
      Promise.race([flightBoardFor(snapshot), new Promise((r) => setTimeout(r, 6000)).then(() => quickBoard)]),
      // 1.4.2 Trip weather widget: each stop of the next trip with its days' weather
      within(6000, tripWeatherFor(snapshot.upcomingTrip), was?.tripWeather ?? null),
      // 1.4.2 Passport, Price watch and Packing widgets
      within(6000, passportFor(homeZone), lastSent?.passport ?? null),
      within(6000, windowSeatFor(homeZone), lastSent?.windowSeat ?? null),
      within(6000, priceWatchFor(args.tripCollections, args.hotels), lastSent?.priceWatch ?? null),
      within(6000, packingFor(args.tripCollections, args.hotels), was?.packing ?? null),
    ]);
    // N149: every trip's journeys, flight board, weather and packing, for widgets set to one trip (only on 1.4.3+,
    // where Edit Widget and the Android pencil can choose a trip; a few small lists, the weather from the free forecast)
    if (widgetsTakeChoices()) {
      try {
        const byId = new Map(args.hotels.map((h) => [h.id, h] as const));
        const fb = require('./flightBoardWidget') as typeof import('./flightBoardWidget');
        const legsByTrip: Record<string, WidgetFlightSnapshot[]> = {};
        const boardByTrip: Record<string, WidgetFlightBoard | null> = {};
        const weatherByTrip: Record<string, WidgetTripWeather | null> = {};
        const packingByTrip: Record<string, WidgetPacking | null> = {};
        await Promise.all((snapshot.trips ?? []).slice(0, 8).map(async (t) => {
          const trip = args.tripCollections.find((c) => c.id === t.id);
          if (!trip) return;
          legsByTrip[t.id] = t.id === snapshot.upcomingTrip?.id && snapshot.legs ? snapshot.legs : await readTripLegs(trip.id, trip.hotelIds, byId);
          const withPhoto = new Set<string>([...t.stops.map((s) => s.id), ...snapshot.shortlist.map((h) => h.id)]);
          boardByTrip[t.id] = await within<WidgetFlightBoard | null>(6000, fb.buildFlightBoard(hotelBrief, (id) => (id && withPhoto.has(id) ? widgetImageKey(id) : undefined), t.id), lastSent?.flightBoardByTrip?.[t.id] ?? null);
          weatherByTrip[t.id] = t.id === snapshot.upcomingTrip?.id ? (snapshot.tripWeather ?? null) : await within(6000, tripWeatherFor(t), lastSent?.tripWeatherByTrip?.[t.id] ?? null);
          packingByTrip[t.id] = await within(6000, packingFor(args.tripCollections, args.hotels, t.id), lastSent?.packingByTrip?.[t.id] ?? null);
        }));
        snapshot.legsByTrip = legsByTrip;
        snapshot.flightBoardByTrip = boardByTrip;
        snapshot.tripWeatherByTrip = weatherByTrip;
        snapshot.packingByTrip = packingByTrip;
        snapshot.priceWatches = await allWatchedPrices();
      } catch {
        // the widgets fall back to the next trip
      }
    }
    // N152: widgets made in the app, every value filled from the data above (the AI only chose the blocks)
    let madeHotelIds: string[] = [];
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const maker = require('./widgetMaker') as typeof import('./widgetMaker');
      const recipes = await maker.loadRecipes();
      madeHotelIds = maker.recipeHotelIds(recipes);
      const nextId = snapshot.upcomingTrip?.id;
      {
        lastResolveData = {
          // the example trip isn't in `trips` (no reminders for it), but a widget may still be made about it
          trips: [...(snapshot.trips ?? []), ...(snapshot.upcomingTrip && !(snapshot.trips ?? []).some((x) => x.id === snapshot.upcomingTrip!.id) ? [snapshot.upcomingTrip] : [])],
          shortlist: snapshot.shortlist,
          compare: snapshot.compare ?? null,
          legsByTrip: { ...(snapshot.legsByTrip ?? {}), ...(nextId && snapshot.legs ? { [nextId]: snapshot.legs } : {}) },
          weatherByTrip: { ...(snapshot.tripWeatherByTrip ?? {}), ...(nextId ? { [nextId]: snapshot.tripWeather ?? null } : {}) },
          packingByTrip: { ...(snapshot.packingByTrip ?? {}), ...(snapshot.packing ? { [snapshot.packing.tripId]: snapshot.packing } : {}) },
          priceWatches: snapshot.priceWatches ?? (snapshot.priceWatch ? [snapshot.priceWatch] : []),
          hotelsById: new Map(args.hotels.map((h) => [h.id, h] as const)),
          visual: visualFor,
          here: await getLastLocation().catch(() => null),
        };
        // real drive times to the airports of flights in the next 3 days: Apple Maps on iPhone (traffic included),
        // the free OSRM route on Android; the widget falls back to its distance estimate without them
        lastResolveData.driveMin = await within(5000, airportDriveMinutes(lastResolveData.legsByTrip, lastResolveData.here), {});
        // the same drive times on the flight itself, so both watches show "35 min drive" before take-off (Oliver 20 Dec)
        const dm = (lastResolveData.driveMin ?? {}) as Record<string, number>;
        for (const l of [...(snapshot.legs ?? []), ...(snapshot.flights ?? [])]) if (l.fromCode && typeof dm[l.fromCode] === 'number') l.driveMinutes = dm[l.fromCode];
        if (snapshot.flightBoard && typeof dm[snapshot.flightBoard.fromCode] === 'number') snapshot.flightBoard.driveMinutes = dm[snapshot.flightBoard.fromCode];
        if (recipes.length) snapshot.customWidgets = inLanguage(maker.resolveCustomWidgets(recipes, lastResolveData));
      }
    } catch {
      // the other widgets carry on
    }
    // the Watch's taxi card and bedside clock: tonight's hotel in the local script, its time zone and tomorrow's weather
    try {
      const watchExtras = await within(5000, buildWatchExtras(snapshot.upcomingTrip), null);
      if (watchExtras) (snapshot as StayOddsWidgetSnapshot & { watchExtras?: unknown }).watchExtras = watchExtras;
    } catch {
      // the Watch fetches what it lacks itself
    }
    // Wear OS 1.4.9 watch: the hotel photos' web addresses, so the watch downloads them itself (the phone build sends it
    // only this JSON). A new optional field; iOS and older builds ignore it.
    addWatchPhotoUrls(snapshot, args.hotels);
    // a trip that is only a flight, with no hotel yet: its flights join the Watch's list (29 Dec 2026: it never got there while
    // another trip had a hotel). Only the Watch reads this list; a widget has its own flight board, which looks at every trip
    await addLooseFlights(snapshot, ordered);
    // every name in its widget form, so nothing on a widget or a watch is ever cut off
    const named = withWidgetNames(snapshot);
    // several syncs can run at once and a slow older one can finish last: it put the trip before back on the widgets
    // (Oliver, 28 Dec 2026: the widget stayed on the old trip until it was changed by hand)
    if (run < syncWritten) return;
    syncWritten = run;
    const json = JSON.stringify(named);
    const hash = JSON.stringify({ ...named, updatedAt: 0 });
    const bridge = getNativeBridge();

    // the app just opened and nothing is different from what the widgets were given in the last 3 hours: every widget was drawn
    // again for it, and a phone with many of them ran out of widget memory and showed them blank (Oliver, 2 Jan 2027)
    const given = await AsyncStorage.getItem(GIVEN_KEY).catch(() => null);
    const same = !lastPayloadHash && alreadyGiven(given, hash, nativeVersion(), Date.now());
    if (same) lastPayloadHash = hash;
    if (hash !== lastPayloadHash) {
      lastPayloadHash = hash;
      void AsyncStorage.setItem(GIVEN_KEY, givenNote(hash, nativeVersion(), Date.now())).catch(() => undefined);
      lastSent = named;
      void AsyncStorage.setItem(LAST_SENT_KEY, json).catch(() => undefined);
      if (bridge?.syncSnapshot) {
        await bridge.syncSnapshot(json, APP_GROUP_ID);
      }
      // hotel photos for the widgets (small copies, refreshed every two weeks at most)
      if (bridge?.cacheWidgetImages) {
        const byId = new Map(args.hotels.map((h) => [h.id, h] as const));
        const ids = new Set<string>();
        for (const st of snapshot.upcomingTrip?.stops ?? []) ids.add(st.id);
        if (snapshot.upcomingTrip?.topRated) ids.add(snapshot.upcomingTrip.topRated.id);
        // the list is cut at 40 photos: near you, the pair you compared and the shortlist fill the watch's whole screen, so
        // they come before the hotels of later trips (30 Dec 2026)
        for (const n of snapshot.nearby ?? []) ids.add(n.id);
        if (snapshot.compare) {
          ids.add(snapshot.compare.a.id);
          ids.add(snapshot.compare.b.id);
        }
        for (const h of snapshot.shortlist) ids.add(h.id);
        // N149: a widget can be set to any trip, so every trip's hotels get a photo
        for (const t of snapshot.trips ?? []) {
          for (const st of t.stops) ids.add(st.id);
          if (t.topRated) ids.add(t.topRated.id);
        }
        if (snapshot.latestFilm?.hotelId) ids.add(snapshot.latestFilm.hotelId);
        for (const id of madeHotelIds) ids.add(id);
        // the Near Me widget ranks hotels itself (top 3 within the first radius holding 3), so cache those too
        if (here) for (const n of findNearby(args.hotels, here, 3, 3)) ids.add(n.hotel.id);
        const hotelsForPhotos = [...ids].map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h));
        // 1.3.0 build 31+: hotel photos bundled in the app are copied straight from the app (no download, works
        // offline, none of our bandwidth); older builds only take https links
        const local = typeof bridge.cachesLocalImages === 'function' && bridge.cachesLocalImages();
        const jobs = (
          await Promise.all(
            hotelsForPhotos.map(async (h) => {
              const bundledUrl = local ? await bundledPhotoFile(h.id) : null;
              return { key: widgetImageKey(h.id), url: bundledUrl ?? widgetPhotoUrl(h) };
            })
          )
        ).filter((j): j is { key: string; url: string } => Boolean(j.url));
        void savePhotosOnce(jobs, (list) => bridge.cacheWidgetImages!(JSON.stringify(list), APP_GROUP_ID));
      }
    }

    // compact hotel list for Shortcuts questions ("what's the StayOdds score for ...")
    if (bridge?.saveHotelCatalog && !catalogSaved && args.hotels.length > 50) {
      catalogSaved = true;
      const catalog = args.hotels
        .map((h) => ({
          id: h.id,
          n: h.name,
          // the name as widgets write it, only where it differs
          ...(widgetHotelName(h.name, h.location) !== h.name ? { w: widgetHotelName(h.name, h.location) } : null),
          l: h.location,
          c: h.country,
          s: computeStayOdds(h).greatStayOdds,
          // N151: brand and a short line for Siri / Apple Intelligence ("the hotel with overwater villas")
          ...(h.brand ? { b: h.brand } : null),
          ...((h.standout || h.verdict) ? { d: String(h.standout || h.verdict).replace(/\s+/g, ' ').trim().slice(0, 160) } : null),
          // coordinates for the Near Me widget and nearby alerts
          ...(typeof h.lat === 'number' && typeof h.lng === 'number' && !(h.lat === 0 && h.lng === 0)
            ? { a: Math.round(h.lat * 1e5) / 1e5, o: Math.round(h.lng * 1e5) / 1e5 }
            : null),
        }))
        .filter((h) => typeof h.s === 'number');
      void bridge
        .saveHotelCatalog(JSON.stringify(catalog), APP_GROUP_ID)
        .then(() => refreshNearbyAlerts())
        .catch(() => false);
    }

    // Index top curated hotels into iOS CoreSpotlight once per session when native bridge supports it
    if (
      Platform.OS === 'ios' &&
      bridge?.indexSpotlight &&
      args.hotels.length > 0 &&
      spotlightIndexedCount === 0
    ) {
      spotlightIndexedCount = args.hotels.length;
      const topSpotlight = args.hotels.slice(0, 600).map((h) => ({
        id: h.id,
        name: h.name,
        location: h.location,
        country: h.country,
        stayOdds: computeStayOdds(h).greatStayOdds,
      }));
      void bridge.indexSpotlight(JSON.stringify(topSpotlight)).catch(() => {});
    }
  } catch {
    // Never interrupt app UX if widget bridge is unavailable
  }
}

/** Save one photo (by key) for widgets / Live Activities, e.g. a country photo for a flight with no hotel. */
export async function cacheWidgetPhoto(key: string, url: string): Promise<void> {
  try {
    const bridge = getNativeBridge();
    if (bridge?.cacheWidgetImages) await bridge.cacheWidgetImages(JSON.stringify([{ key, url }]), APP_GROUP_ID);
  } catch {
    // ignore
  }
}

/**
 * N35 (Flighty-style countdown): once a flight's Live Activity has a push token, hand the flight to Supabase,
 * which sends the island the time left ("1h" over "29m") every 5 minutes until it lands. Free (Supabase's Edge
 * Function allowance, Apple's push service), text only, a few hundred bytes a push. Builds before N35 do nothing.
 */
const LIVE_PUSH_URL = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/live-activity-push';
// only the newest registration is sent: the start's (timetable times) and the live refresh's (late times) both wait for
// Apple's token and raced, so the server could keep the timetable and its 5-minute push put 00:15 / 02:00 back on the
// Lock Screen while the app said 00:54 / 02:19 (20 Dec, LO 1285 replayed on the Duo simulator)
let livePushSeq = 0;
async function registerLivePush(bridge: NativeBridge, payload: LiveActivityPayload): Promise<void> {
  const b = bridge as { liveActivityPushToken?: () => string | null };
  if (typeof b.liveActivityPushToken !== 'function') return;
  const seq = ++livePushSeq;
  let token: string | null = null;
  // Apple hands the token over a moment after the activity starts
  for (let i = 0; i < 15 && !token; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      token = b.liveActivityPushToken() ?? null;
    } catch {
      return;
    }
  }
  if (!token) return;
  const p = payload as LiveActivityPayload & { departAtMs?: number; arriveAtMs?: number; flightCode?: string; flightNumber?: string; flightDate?: string };
  const plus = await cardPlus(flightPlusKey(p.flightNumber, p.flightDate)).catch(() => ({}));
  if (seq !== livePushSeq) return;
  try {
    await fetch(LIVE_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` },
      body: JSON.stringify({
        action: 'register',
        token,
        // a push replaces the island's whole state, so Supabase keeps what the app started it with
        state: {
          ...plus,
          subtitle: payload.subtitle ?? '',
          statusLabel: payload.statusLabel ?? 'FLIGHT',
          hasStarlink: Boolean((payload as { hasStarlink?: boolean }).hasStarlink),
          stayOdds: payload.stayOdds ?? null,
          homeArrive: (p as { homeArrive?: string }).homeArrive ?? null,
          homeArriveBase: (p as { homeArriveBase?: string; homeArrive?: string }).homeArriveBase ?? (p as { homeArrive?: string }).homeArrive ?? null,
          // the timetable's landing on the clock there, for a flight only its first airport tells about
          landDue: localClock((p as { schedArriveAtMs?: number }).schedArriveAtMs ?? p.arriveAtMs, (p as { toCode?: string }).toCode),
          departDue: localClock((p as { schedDepartAtMs?: number }).schedDepartAtMs ?? p.departAtMs, (p as { fromCode?: string }).fromCode),
          gate: (p as { gate?: string }).gate ?? null,
          // kept by the server once it passes them through (docs/live-activity-push.patch)
          liveKnown: Boolean((p as { liveKnown?: boolean }).liveKnown),
          delayMinutes: (p as { delayMinutes?: number }).delayMinutes ?? null,
          departNew: (p as { departNew?: string }).departNew || null,
          arriveNew: (p as { arriveNew?: string }).arriveNew || null,
          baggage: (p as { baggage?: string }).baggage ?? null,
          arriveTerminal: (p as { arriveTerminal?: string }).arriveTerminal ?? null,
          cancelled: Boolean((p as { cancelled?: boolean }).cancelled),
          wxTemp: (p as { wxTemp?: string }).wxTemp ?? null,
          wxSymbol: (p as { wxSymbol?: string }).wxSymbol ?? null,
          wxWords: (p as { wxWords?: string }).wxWords ?? null,
          homeTz: (p as { homeTz?: string }).homeTz ?? null,
          homeName: (p as { homeName?: string }).homeName ?? null,
          homeAway: Boolean((p as { homeAway?: boolean }).homeAway),
          // N140: 1.4.0+ cards (they have the push-to-start function) go stale 15 minutes after a push to hand over to
          // Apple's moving bar; older cards read stale as landed, so they keep the landing time
          shortStale: typeof (bridge as { liveActivityPushToStartToken?: unknown }).liveActivityPushToStartToken === 'function',
          // N367: 1.9.4+ cards can name another airport; the server takes an older card down soon after a diversion
          ...(Platform.OS === 'ios' && (require('./nativeVersion') as typeof import('./nativeVersion')).atLeastVersion(1, 9, 4) ? { facts: true } : {}),
          // so the server can look the flight up itself every 5 minutes and push it over messaging Wi-Fi (Oliver 18 Dec)
          flightNumber: (p as { flightNumber?: string }).flightNumber ?? null,
          yours: (require('./flightStatus') as typeof import('./flightStatus')).manualForServer((p as { flightNumber?: string }).flightNumber, (p as { flightDate?: string }).flightDate),
          flightDate: (p as { flightDate?: string }).flightDate ?? null,
          schedDepartAt: (p as { schedDepartAtMs?: number }).schedDepartAtMs ?? p.departAtMs ?? null,
          schedArriveAt: (p as { schedArriveAtMs?: number }).schedArriveAtMs ?? p.arriveAtMs ?? null,
          fromCode: (p as { fromCode?: string }).fromCode ?? null,
          toCode: (p as { toCode?: string }).toCode ?? null,
          // N172: so the server can also reload the flight widgets with a WidgetKit push
          widgetToken: (() => {
            try {
              return (bridge as { widgetPushToken?: () => string | null }).widgetPushToken?.() ?? null;
            } catch {
              return null;
            }
          })(),
        },
        departAt: p.departAtMs ?? null,
        arriveAt: p.arriveAtMs ?? null,
        targetAt: p.targetTimestampMs,
        flightCode: p.flightCode ?? null,
        demo: payload.statusLabel === 'DEMO',
      }),
    });
  } catch {
    // no network: the island keeps its own clock and countdown
  }
}

/** home's time zone for the Lock Screen card's live "at home" clock; homeAway when either airport is on another clock */
async function liveHomeFields(p: { fromCode?: string; toCode?: string }): Promise<{ homeTz?: string; homeName?: string; homeAway?: boolean }> {
  try {
    const z = await getHomeTimeZone();
    return { homeTz: z, homeName: zoneShortName(z), homeAway: awayFromHome(p.fromCode, p.toCode, z) };
  } catch {
    return {};
  }
}

/** iOS holds five cards for an app, the waiting ones counted: when hotel cards took every place, tonight's own card and a flight's
 * were refused without a word (Oliver, 31 Dec 2026). Three wait, so there is always room. */
const WAITING_CARDS = 3;
const WAITING_KEY = 'stayodds_stay_cards_v2';
/** one at a time: two askings at the same moment each put up the whole list, every card twice */
let cardQueue: Promise<unknown> = Promise.resolve();
function inCardQueue<T>(job: () => Promise<T>): Promise<T> {
  const run = cardQueue.then(job, job);
  cardQueue = run.catch(() => undefined);
  return run;
}
/** phones that still hold the five or the doubles of before: the waiting ones go, and scheduleStayCards puts three back */
const clearOldWaitingCards = () =>
  inCardQueue(async () => {
    if (!(await AsyncStorage.getItem('stayodds_stay_cards_v1'))) return;
    const fn = (getNativeBridge() as { scheduleStayCards?: (cards: object[]) => Promise<number> } | null)?.scheduleStayCards;
    if (fn) await fn([]);
    await AsyncStorage.multiRemove(['stayodds_stay_cards_v1', WAITING_KEY]);
  }).catch(() => undefined);

export async function startTripLiveActivity(payload: LiveActivityPayload): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.startLiveActivity) return false;
    // never a flight more than a day away: Apple's timer counts it in hours ("548:41:45", Oliver 24 Dec 2026)
    if (payload.mode === 'flight' && payload.departAtMs != null && payload.departAtMs - Date.now() > 24 * 3600000) return false;
    // Live Activities don't draw a photo bigger than their own frame, so the 1200 px widget copy left the Lock
    // Screen and island blank (build 32, Oliver 4 Dec). Until a build sizes it down (liveActivityFitsPhotos), send
    // no saved photo and let the native side use the 640 px destination photo bundled with the app.
    const fits = typeof (bridge as { liveActivityFitsPhotos?: () => boolean }).liveActivityFitsPhotos === 'function';
    // 1.5.3: home's clock, so the card shows the time back home live (Oliver 20 Dec: "visible at all times")
    payload = { ...payload, ...(await liveHomeFields(payload)) };
    // 1.4.2: the weather where you land, or today's at the hotel (older builds ignore these fields)
    if (!(payload as { wxTemp?: string }).wxTemp) {
      const wx = liveWeatherFor(payload);
      if (wx) payload = { ...payload, ...wx };
    }
    await clearOldWaitingCards();
    const asked = await bridge.startLiveActivity({
      ...payload,
      imageKey: fits || !payload.regionKey ? payload.imageKey : undefined,
      // the destination's flag for the island ring (next build; older builds ignore it)
      destFlag: flagForCountry(payload.destCountry) ?? flagForRegion(payload.regionKey),
      stayOdds: payload.stayOdds ?? undefined,
    });
    // 1.8.15 answers yes even when iOS refused the card: look whether one is really up
    const ok = asked && liveActivityRunningNow() !== false;
    if (ok) void AsyncStorage.setItem(LIVE_PAYLOAD_KEY, JSON.stringify({ ...payload, phase: null })).catch(() => undefined);
    if (ok && payload.mode === 'flight') void registerLivePush(bridge, payload);
    // a new card starts from the timetable: give it the saved delay and new times straight away, not at the next look-up
    // (20 Dec, Duo simulator: a fresh LO 9285 card said 00:15 / 02:00 while the app said 00:54 / 02:19)
    if (ok && payload.mode === 'flight') setTimeout(() => void refreshLiveActivity().catch(() => undefined), 1500);
    return ok;
  } catch {
    return false;
  }
}

const LIVE_PAYLOAD_KEY = 'stayodds_live_payload_v1';
const STAY_SCHEDULE_KEY = 'stayodds_stay_schedule_v1';

type StayRow = { hotelId: string; name: string; location?: string; odds: number | null; checkIn: string; checkOut: string; nights: number; lat?: number; lng?: number };

/** The planner saves each trip's stays here, so the nights card can start without the hotel list loaded. */
export async function saveStaySchedule(tripId: string, tripName: string, rows: StayRow[]): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STAY_SCHEDULE_KEY);
    const all: Record<string, { name: string; rows: StayRow[] }> = raw ? JSON.parse(raw) : {};
    all[tripId] = { name: tripName, rows };
    await keepStays(all, raw);
  } catch {
    // ignore
  }
}

async function keepStays(all: Record<string, { name: string; rows: StayRow[] }>, before: string | null): Promise<void> {
  const json = JSON.stringify(all);
  if (json === before) return;
  await AsyncStorage.setItem(STAY_SCHEDULE_KEY, json);
  // Android's own list of cards follows the new dates at once (N257)
  if (Platform.OS === 'android') await (require('./liveFlight') as typeof import('./liveFlight')).syncAndroidCards(await autoLiveEnabled());
  else void scheduleStayCards().catch(() => undefined);
}

/**
 * Every trip's stays, each time the app opens or a trip changes. Before 1.7.12 only the Trips page saved them, so a trip a
 * travel partner had moved, or one never opened there, put the wrong day on the Lock Screen, and a deleted trip stayed.
 */
async function saveAllStays({ tripCollections, hotels }: { tripCollections: TripCollection[]; hotels: Hotel[] }): Promise<void> {
  if (!hotels.length) return;
  if (!tripCollections.length) {
    // the last trip was deleted: its cards go too. An empty list while the trips are still loading changes nothing
    const kept = await AsyncStorage.getItem('stayodds_trip_collections_v1');
    if (kept === '[]') await keepStays({}, await AsyncStorage.getItem(STAY_SCHEDULE_KEY));
    return;
  }
  const meta = await readAllTripMeta();
  const all: Record<string, { name: string; rows: StayRow[] }> = {};
  for (const trip of [...tripCollections].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const rows = tripStopDates(trip, meta[trip.id], hotels, tripStartDate(meta[trip.id])).map(({ hotel: h, checkIn, checkOut }) => ({
      hotelId: h.id,
      name: h.name,
      location: [widgetCity(h.location, h.country), h.country].filter(Boolean).join(', '),
      odds: computeStayOdds(h).greatStayOdds,
      checkIn,
      checkOut,
      nights: Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000),
      lat: h.lat,
      lng: h.lng,
    }));
    if (rows.length) all[trip.id] = { name: trip.name, rows };
  }
  const before = await AsyncStorage.getItem(STAY_SCHEDULE_KEY);
  await keepStays(all, before);
  // the same stays as last time: the waiting cards still need the hotel list for their logo, which has only just come
  if (JSON.stringify(all) === before) void scheduleStayCards().catch(() => undefined);
}

/**
 * N339 (Oliver, 31 Dec 2026: "do them all"): the hotel's Lock Screen card comes up on the day by itself, with StayOdds closed. iOS 26
 * keeps the cards for later; the list goes to the phone only, never to a server. Before 1.8.15, or on iOS 18 to 25, the card
 * still starts when StayOdds is opened (startStayLiveIfDue).
 */
async function scheduleStayCards(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  await clearOldWaitingCards();
  await inCardQueue(putUpWaitingCards);
}
async function putUpWaitingCards(): Promise<void> {
  const fn = (getNativeBridge() as { scheduleStayCards?: (cards: object[]) => Promise<number> } | null)?.scheduleStayCards;
  if (!fn) return;
  const cards: { startAtMs: number }[] = [];
  if (await autoLiveEnabled()) {
    // the logo and the place's photo come from the hotel list: saveAllStays asks again once it is loaded
    if (!lastArgs?.hotels.length) return;
    const raw = await AsyncStorage.getItem(STAY_SCHEDULE_KEY);
    const all: Record<string, { name: string; rows: StayRow[] }> = raw ? JSON.parse(raw) : {};
    const { airportTimeZone, nearestAirport, zoneOffsetMinutes } = require('./airports') as typeof import('./airports');
    const { t } = require('./i18n') as typeof import('./i18n');
    const landings = await (require('./liveFlight') as typeof import('./liveFlight')).comingLandings();
    const now = Date.now();
    // the app has already put up today's hotel card: no second one beside it
    const cur = JSON.parse((await AsyncStorage.getItem(LIVE_PAYLOAD_KEY)) || 'null') as LiveActivityPayload | null;
    const showing = cur?.mode === 'checkin' && liveActivityRunningNow() === true ? cur.deepLink : null;
    for (const [tripId, trip] of Object.entries(all)) {
      if (tripId === 'trip_showcase_asia_maldives') continue;
      for (const r of trip.rows) {
        const zone = r.lat == null || r.lng == null ? null : airportTimeZone(nearestAirport(r.lat, r.lng, 600)?.code);
        const h = lastArgs?.hotels.find((x) => x.id === r.hotelId);
        for (const c of stayCardTimes(r, zone, landings, zoneOffsetMinutes)) {
          if (c.startAt < now + 2 * 60000 || c.startAt > now + 21 * 86400000) continue;
          if (showing === `stayodds://hotel/${encodeURIComponent(r.hotelId)}` && c.startAt < now + 8 * 3600000) continue;
          const checkin = c.kind === 'checkin';
          cards.push({
            startAtMs: c.startAt,
            tripName: trip.name,
            title: r.name,
            subtitle: r.location || '',
            mode: 'checkin',
            deepLink: `stayodds://hotel/${encodeURIComponent(r.hotelId)}`,
            stayOdds: r.odds ?? undefined,
            statusLabel: checkin ? 'CHECK-IN' : 'CHECK-OUT',
            targetTimestampMs: c.targetAt,
            ...(checkin ? { arriveTime: '15:00', checkOutAtMs: hotelMoment(r.checkOut, 11, zone, zoneOffsetMinutes) } : { phase: 'stay', nightIndex: c.night }),
            imageKey: widgetImageKey(r.hotelId),
            hotelLogoKey: widgetLogoKey(h?.brand, r.hotelId),
            hotelName: r.name,
            regionKey: h ? widgetRegionKey(h) : undefined,
            nights: r.nights,
            stayTz: zone ?? undefined,
            arrival: 'none',
            alertTitle: r.name,
            alertBody: checkin ? t('Check-in is today') : t('Night {n} of {total}').replace('{n}', String(c.night)).replace('{total}', String(r.nights)),
          } as unknown as { startAtMs: number });
        }
      }
    }
  }
  cards.sort((a, b) => a.startAtMs - b.startAtMs);
  const list = cards.slice(0, WAITING_CARDS).map((c) => Object.fromEntries(Object.entries(c).filter(([, v]) => v != null)));
  // the same list again only once a day: iOS keeps it by itself
  const sig = JSON.stringify([new Date().toISOString().slice(0, 10), list]);
  if ((await AsyncStorage.getItem(WAITING_KEY)) === sig) return;
  if ((await fn(list)) >= 0) await AsyncStorage.setItem(WAITING_KEY, sig);
}
// switched off in Settings: the waiting cards go too; on again: they come back
if (Platform.OS === 'ios') onAutoLiveChange(() => setTimeout(() => void scheduleStayCards().catch(() => undefined), 300));

const ANDROID_STAY_HAND = 'stayodds_android_stay_hand_v1';
/** the hotel's own time zone, from the airport nearest to it */
const stayZone = (lat?: number, lng?: number): string | null => {
  const { airportTimeZone, nearestAirport } = require('./airports') as typeof import('./airports');
  return lat == null || lng == null ? null : (airportTimeZone(nearestAirport(lat, lng, 600)?.code) ?? null);
};
/** a stay's card can be put up from a day before check-in until check-out, on the hotel's own clock */
export function stayCardOpen(r: { checkIn: string; checkOut: string; lat?: number; lng?: number }, now = Date.now()): boolean {
  // Android's card is started by the phone itself and keeps the phone's own clock (LiveSchedule.kt)
  if (Platform.OS === 'android') return androidStartsCards() && now >= new Date(`${r.checkIn}T08:00:00`).getTime() && now < new Date(`${r.checkOut}T11:00:00`).getTime();
  const { zoneOffsetMinutes } = require('./airports') as typeof import('./airports');
  const zone = stayZone(r.lat, r.lng);
  return now >= hotelMoment(r.checkIn, 15, zone, zoneOffsetMinutes) - 86400000 && now < hotelMoment(r.checkOut, 11, zone, zoneOffsetMinutes);
}
/** The hotel's card on the Lock Screen (Android: the notifications) now, from its button, as a flight's has (Oliver, 31 Dec 2026).
 * It counts to check-in at 15:00, then says which night it is; all on the hotel's own clock, so it is right from home too. */
export async function startStayCard(tripId: string, tripName: string, hotel: Hotel, checkIn: string, checkOut: string, nights: number, odds: number | null): Promise<boolean> {
  if (Platform.OS === 'android') {
    // the phone's own hotel card, brought back even when it was swiped away; a flight's makes way for it, as on the iPhone
    await AsyncStorage.setItem(ANDROID_STAY_HAND, JSON.stringify({ id: `${tripId}:${hotel.id}:${checkIn}`, checkIn, n: Date.now() }));
    await getNativeBridge()?.endLiveFlightNotification?.();
    await (require('./liveFlight') as typeof import('./liveFlight')).syncAndroidCards(await (require('./liveSettings') as typeof import('./liveSettings')).autoLiveEnabled());
    return true;
  }
  const { zoneOffsetMinutes } = require('./airports') as typeof import('./airports');
  const zone = stayZone(hotel.lat, hotel.lng);
  const inAt = hotelMoment(checkIn, 15, zone, zoneOffsetMinutes), outAt = hotelMoment(checkOut, 11, zone, zoneOffsetMinutes), now = Date.now();
  const before = now < inAt;
  // a night lasts until morning: at half past one it is still last night's
  const night = Math.min(nights, Math.max(1, Math.floor((now - hotelMoment(checkIn, 6, zone, zoneOffsetMinutes)) / 86400000) + 1));
  const deepLink = `stayodds://hotel/${encodeURIComponent(hotel.id)}`;
  return startTripLiveActivity({
    tripName,
    title: hotel.name,
    subtitle: hotel.location || '',
    mode: 'checkin',
    deepLink,
    stayOdds: odds,
    statusLabel: before ? 'CHECK-IN' : 'CHECK-OUT',
    targetTimestampMs: before ? inAt : outAt,
    ...(before ? { arriveTime: '15:00', checkOutAtMs: outAt } : { phase: 'stay', nightIndex: night }),
    imageKey: widgetImageKey(hotel.id),
    hotelLogoKey: widgetLogoKey(hotel.brand, hotel.id),
    hotelName: hotel.name,
    regionKey: widgetRegionKey(hotel),
    destCountry: hotel.country || undefined,
    nights,
    stayTz: zone ?? undefined,
    arrival: 'none',
    byHand: true,
  } as unknown as LiveActivityPayload);
}

/** true when the phone's clock says the same as the clock at the hotel (or nobody knows the hotel's) */
function onHotelsClock(r: StayRow, now: Date): boolean {
  if (r.lat == null || r.lng == null) return true;
  const { airportTimeZone, nearestAirport, zoneOffsetMinutes } = require('./airports') as typeof import('./airports');
  const zone = airportTimeZone(nearestAirport(r.lat, r.lng, 600)?.code);
  return !zone || zoneOffsetMinutes(zone, now) === -now.getTimezoneOffset();
}

/**
 * N10c: while you're staying at a trip's hotel (check-in day from 15:00 until 11:00 on check-out day), the
 * Lock Screen shows "Night 2 of 3" with the hotel photo. Once per night; needs the 1.3 build (updateLiveActivity).
 */
async function startStayLiveIfDue(): Promise<void> {
  if (!(await autoLiveEnabled())) return;
  const bridge = getNativeBridge();
  if (!bridge?.updateLiveActivity || !bridge.startLiveActivity) return;
  const raw = await AsyncStorage.getItem(STAY_SCHEDULE_KEY);
  if (!raw) return;
  const all: Record<string, { name: string; rows: StayRow[] }> = JSON.parse(raw);
  const now = new Date();
  // N84 (Oliver 9 Dec): on check-in day the hotel card starts in the morning, counting down to check-in, unless a
  // flight's card is still running (it hands over to the hotel two hours after landing)
  const flightOn = await (async () => {
    try {
      const cur = JSON.parse((await AsyncStorage.getItem(LIVE_PAYLOAD_KEY)) || 'null') as LiveActivityPayload | null;
      if (!cur || cur.mode !== 'flight') return false;
      const landsAt = cur.arriveAtMs ?? cur.targetTimestampMs;
      // landed and already away from the airport: hand over to the hotel straight away (Oliver 11 Dec)
      if (landsAt < now.getTime()) {
        const { hasLeftAirport } = require('./nearby') as typeof import('./nearby');
        if (await hasLeftAirport((cur as { toCode?: string }).toCode)) return false;
      }
      return landsAt + 2 * 3600000 > now.getTime() && liveActivityRunningNow() !== false;
    } catch {
      return false;
    }
  })();
  // Check-in and check-out are the hotel's own clock. Until the phone is on it (still at home, or on the way) the card
  // would count to the wrong hour and say "Night 1" before anyone has left: the flight keeps the Lock Screen (Oliver's
  // Mexico City, from London, 29 Dec 2026)
  try {
    const cur = JSON.parse((await AsyncStorage.getItem(LIVE_PAYLOAD_KEY)) || 'null') as LiveActivityPayload | null;
    // the sample card from Settings plays anywhere: it was taken down on every lock (31 Dec 2026)
    // and one put up by hand stays, wherever the phone is
    if (cur?.mode === 'checkin' && !(cur as { byHand?: boolean }).byHand && !/· demo$/.test(cur.tripName || '') && liveActivityRunningNow() === true) {
      for (const [tripId, trip] of Object.entries(all)) {
        const r = trip.rows.find((x) => cur.deepLink === `stayodds://hotel/${encodeURIComponent(x.hotelId)}`);
        if (!r || onHotelsClock(r, now)) continue;
        await endTripLiveActivity();
        // it may start again once there
        await AsyncStorage.multiRemove([`stayodds_checkin_live_${tripId}_${r.hotelId}`, ...Array.from({ length: Math.max(1, r.nights) }, (_, i) => `stayodds_stay_live_${tripId}_${r.hotelId}_${i + 1}`)]);
        break;
      }
    }
  } catch {
    // leave the card as it is
  }
  for (const [tripId, trip] of Object.entries(all)) {
    if (tripId === 'trip_showcase_asia_maldives') continue;
    for (const r of trip.rows) {
      if (!onHotelsClock(r, now)) continue;
      const morning = new Date(`${r.checkIn}T08:00:00`);
      const checkInAt = new Date(`${r.checkIn}T15:00:00`);
      if (!flightOn && now >= morning && now < checkInAt) {
        const ciKey = `stayodds_checkin_live_${tripId}_${r.hotelId}`;
        if (await AsyncStorage.getItem(ciKey)) return;
        await AsyncStorage.setItem(ciKey, '1');
        const h = lastArgs?.hotels.find((x) => x.id === r.hotelId);
        await startTripLiveActivity({
          tripName: trip.name,
          title: r.name,
          subtitle: r.location || '',
          mode: 'checkin',
          deepLink: `stayodds://hotel/${encodeURIComponent(r.hotelId)}`,
          stayOdds: r.odds,
          statusLabel: 'CHECK-IN',
          targetTimestampMs: checkInAt.getTime(),
          arriveTime: '15:00',
          imageKey: widgetImageKey(r.hotelId),
          hotelLogoKey: widgetLogoKey(h?.brand, r.hotelId),
          hotelName: r.name,
          regionKey: h ? widgetRegionKey(h) : undefined,
          destCountry: h?.country || undefined,
          nights: r.nights,
          arrival: 'none',
        });
        // refused by iOS: the next opening tries again
        if (liveActivityRunningNow() === false) await AsyncStorage.removeItem(ciKey);
        return;
      }
      const start = new Date(`${r.checkIn}T15:00:00`);
      const end = new Date(`${r.checkOut}T11:00:00`);
      if (!(now >= start && now < end)) continue;
      const night = Math.min(r.nights, Math.max(1, Math.floor((now.getTime() - new Date(`${r.checkIn}T00:00:00`).getTime()) / 86400000) + 1));
      const key = `stayodds_stay_live_${tripId}_${r.hotelId}_${night}`;
      if (await AsyncStorage.getItem(key)) return;
      await AsyncStorage.setItem(key, '1');
      await startTripLiveActivity({
        tripName: trip.name,
        title: r.name,
        subtitle: r.location || '',
        mode: 'checkin',
        deepLink: `stayodds://hotel/${encodeURIComponent(r.hotelId)}`,
        stayOdds: r.odds,
        statusLabel: 'CHECK-OUT',
        targetTimestampMs: end.getTime(),
        imageKey: widgetImageKey(r.hotelId),
        hotelLogoKey: widgetLogoKey(lastArgs?.hotels.find((x) => x.id === r.hotelId)?.brand, r.hotelId),
        destCountry: lastArgs?.hotels.find((x) => x.id === r.hotelId)?.country || undefined,
        regionKey: (() => {
          const h = lastArgs?.hotels.find((x) => x.id === r.hotelId);
          return h ? widgetRegionKey(h) : undefined;
        })(),
        nights: r.nights,
        arrival: 'none',
      });
      if (liveActivityRunningNow() === false) await AsyncStorage.removeItem(key);
      else await bridge.updateLiveActivity({ phase: 'stay', nightIndex: night });
      return;
    }
  }
}

/**
 * When the app comes back to the front, move a running flight Live Activity on: boarding in the last 45 minutes
 * (with a gentle alert), landed after arrival. Needs a 1.3 build (updateLiveActivity); does nothing before that.
 */
/** "2026-12-10T22:20:00+00:00" (the flight API gives airport-local times) -> "22:20" */
const apiClock = (s: string | null | undefined) => (s && s.length >= 16 ? s.slice(11, 16) : '');

type LivePayload = LiveActivityPayload & { phase?: string | null; schedDepartAtMs?: number; schedArriveAtMs?: number; leftAtMs?: number; landedAtMs?: number; downAtMs?: number; divertedTo?: string; divertedCity?: string; heardAtMs?: number };

/**
 * N84: the live gate, delay, new times and baggage belt for the running flight Live Activity, from the same
 * cached flight-status lookup the trip screens use (at most two lookups per flight, from 8 h before departure).
 * Returns only what changed, ready for updateLiveActivity, plus a gentle alert for a new delay, gate or cancellation.
 */
/** a landing on the clock where it lands, "2026-12-30T16:35" */
function localClock(ms: number | null | undefined, code?: string | null): string | null {
  const { airportTimeZone, zoneOffsetMinutes } = require('./airports') as typeof import('./airports');
  const zone = airportTimeZone(code);
  return ms && zone ? new Date(ms + zoneOffsetMinutes(zone, new Date(ms)) * 60000).toISOString().slice(0, 16) : null;
}

async function liveFlightChanges(p: LivePayload): Promise<{ changes?: Partial<LivePayload>; alert?: { alertTitle: string; alertBody: string }; downAt?: number } | null> {
  if (!p.flightNumber || !p.flightDate || !p.departAtMs) return null;
  // required here, not imported at the top: flightStatus -> demoTrip -> widgetSync would be a cycle
  const { fetchLiveFlight, legEnds } = require('./flightStatus') as typeof import('./flightStatus');
  const schedDep = p.schedDepartAtMs ?? p.departAtMs;
  const schedArr = p.schedArriveAtMs ?? p.arriveAtMs;
  const l = await fetchLiveFlight(p.flightNumber, p.flightDate, new Date(schedDep), schedArr ? new Date(schedArr) : undefined, false, legEnds(p));
  // no news ever, and the time you set yourself is taken off again: back to the timetable (the card kept the removed landing)
  if (!l && !p.liveKnown && schedArr && (p.arriveAtMs !== schedArr || p.departAtMs !== schedDep)) {
    return { changes: { departAtMs: schedDep, arriveAtMs: schedArr, ...(p.mode === 'flight' ? { targetTimestampMs: schedArr } : {}), departNew: '', arriveNew: '', delayMinutes: 0, ...(p.homeArriveBase ? { homeArrive: p.homeArriveBase } : {}) } };
  }
  if (!l) return null;
  // ONE landing rule (lib/landingLate.ts), the same as applyLiveTimes (lib/flightStatus.ts) and the server's live-activity-push, so the
  // Lock Screen, Flights page, watch and Android show one arrival time (Oliver 19 Dec, LO 1285: card 22:00, Flights 21:37,
  // landed after 22:00). The trip's own landing stands in for a timetable landing the answer lacks (UA 607, 2 Jan 2027)
  const { landingLate } = require('./landingLate') as typeof import('./landingLate');
  const { delay, arrDelay, yours, moved } = landingLate(l, localClock(schedArr, p.toCode));
  // a trip that already holds the new time: onto the data's timetable first, or the minutes count twice (AM 8, 29 Dec 2026)
  const { dataClockMove } = require('./dataClock') as typeof import('./dataClock');
  const depMove = dataClockMove(localClock(schedDep, p.fromCode), l.depart.scheduled);
  const arrMove = dataClockMove(localClock(schedArr, p.toCode), l.arrive.scheduled);
  const landAt = schedArr ? schedArr + (arrMove + (moved ? arrDelay : 0)) * 60000 : 0;
  // the home-time landing moves with the landing (it was left on the timetable while the local one moved)
  const homeBase = p.homeArriveBase ?? p.homeArrive;
  const landLate = arrDelay + arrMove;
  const homeMoved = homeBase && /^\d{1,2}:\d{2}/.test(homeBase) ? homeBase.replace(/^(\d{1,2}):(\d{2})/, (_m, h, m) => {
    const t = (((+h * 60 + +m + landLate) % 1440) + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }) : undefined;
  // only the airport it leaves from has spoken (Finavia for Helsinki to Bangkok): the timetable's landing on the clock there, or
  // the card counts down to a later landing than the 16:35 it prints (29 Dec 2026)
  const landDue = l.arrive.scheduled || localClock(schedArr, p.toCode);
  const next: Partial<LivePayload> = {
    ...(homeBase ? { homeArriveBase: homeBase } : {}),
    ...(homeMoved ? { homeArrive: homeMoved } : {}),
    schedDepartAtMs: schedDep,
    schedArriveAtMs: schedArr,
    ...(yours && !l.flightStatus ? {} : { liveKnown: true }),
    delayMinutes: delay >= 5 ? delay : 0,
    departNew: delay >= 5 ? apiClock(l.depart.actual || l.depart.estimated) || '' : '',
    arriveNew: (moved || Math.abs(arrMove) >= 1) && landDue ? apiClock(addMinutesIso(landDue, moved ? arrDelay : 0)) || '' : '',
    departAtMs: schedDep + (depMove + (delay >= 5 ? delay : 0)) * 60000,
    ...(schedArr ? { arriveAtMs: landAt } : {}),
    // older cards count down to this, so it moves with the landing too (it stayed on the timetable, 20 Dec)
    ...(schedArr && p.mode === 'flight' ? { targetTimestampMs: landAt } : {}),
    ...(l.depart.gate ? { gate: l.depart.gate } : {}),
    ...(l.arrive.baggage ? { baggage: l.arrive.baggage } : {}),
    // in the air the iPhone card puts its own T in front ("TT2", Oliver 29 Dec 2026), and only when it has no weather to show there:
    // left out then until the build with N300
    ...(l.arrive.terminal && (Platform.OS !== 'ios' || l.flightStatus === 'landed' || (p as { wxTemp?: string }).wxTemp) ? { arriveTerminal: /^\d+[A-Z]?$/i.test(String(l.arrive.terminal).trim()) ? `T${String(l.arrive.terminal).trim()}` : l.arrive.terminal } : {}),
    cancelled: l.flightStatus === 'cancelled',
  };
  // N367: what was really heard, and when: the card says "In the air", "Landed" and "Diverted" from these, never from the clock
  const { heardFacts } = require('./flightFacts') as typeof import('./flightFacts');
  const heard = heardFacts(l, p.fromCode, p.toCode, next.departAtMs!, next.arriveAtMs || undefined);
  if (heard.leftAt) next.leftAtMs = heard.leftAt;
  if (heard.landedAt) next.landedAtMs = heard.landedAt;
  if (heard.divertedTo) {
    const { airportTown } = require('./legSlots') as typeof import('./legSlots');
    Object.assign(next, { divertedTo: heard.divertedTo, divertedCity: airportTown(heard.divertedTo) ?? '' });
  }
  const changes: Partial<LivePayload> = {};
  for (const [k, v] of Object.entries(next)) {
    if ((p as unknown as Record<string, unknown>)[k] !== v) (changes as Record<string, unknown>)[k] = v;
  }
  if (!Object.keys(changes).length) return heard.downAt ? { downAt: heard.downAt } : null;
  if (heard.heardAt) changes.heardAtMs = heard.heardAt;
  const code = (p.flightCode ?? '').split(' · ')[0];
  let alert: { alertTitle: string; alertBody: string } | undefined;
  if (changes.divertedTo) alert = { alertTitle: `${code} is diverted`, alertBody: `Now going to ${changes.divertedCity || changes.divertedTo}` };
  else if (changes.cancelled === true) alert = { alertTitle: `${code} is cancelled`, alertBody: 'Check the airline app for your new flight' };
  else if (changes.delayMinutes && changes.delayMinutes >= 5) alert = { alertTitle: `${code} delayed ${changes.delayMinutes} min`, alertBody: next.departNew ? `Now leaves ${next.departNew}` : 'New time on your Lock Screen' };
  else if (changes.gate) alert = { alertTitle: `${code}: gate ${changes.gate}`, alertBody: `${p.fromCode ?? ''} → ${p.toCode ?? ''}` };
  return { changes, alert, downAt: heard.downAt };
}

/**
 * A flight card Apple put on the Lock Screen by itself (N137 push-to-start) is unknown to the app: no saved payload, so
 * the app never fed it the gate, and its own server registration had no flight number, so the server couldn't either
 * (Oliver 19 Dec, LO 492: gate E20 known, Lock Screen "Gate –"). Take it on: save this flight's payload as the running
 * card's, register its update token with the full flight details, then refresh it (gate, delay, new times) now.
 */
export async function adoptRunningFlightLive(payload: LiveActivityPayload): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.updateLiveActivity) return false;
    if (runningCardIsAnother(payload.fromCode, payload.toCode)) {
      // its number and airports can't be changed: AY 145's gate went onto AM 8's card (29 Dec 2026)
      await endTripLiveActivity().catch(() => false);
      return await startTripLiveActivity(payload);
    }
    payload = { ...payload, ...(await liveHomeFields(payload)) };
    await AsyncStorage.setItem(LIVE_PAYLOAD_KEY, JSON.stringify({ ...payload, phase: null }));
    // a card Apple started has no home clock: give it one
    await bridge.updateLiveActivity({ homeTz: payload.homeTz, homeName: payload.homeName, homeAway: payload.homeAway }).catch(() => false);
    void registerLivePush(bridge, payload);
    await refreshLiveActivity();
    return true;
  } catch {
    return false;
  }
}

/** the route of the card that is up: no airports on a hotel's card, null when none is up or the build can't tell */
export function runningRoute(): { fromCode?: string; toCode?: string } | null {
  try {
    const raw = (getNativeBridge() as { liveActivityState?: () => string | null } | null)?.liveActivityState?.();
    return raw ? (JSON.parse(raw) as { fromCode?: string; toCode?: string }) : null;
  } catch {
    return null;
  }
}

/** the card that is up was started for another route (false when it is the same, or the build can't tell) */
function runningCardIsAnother(fromCode?: string, toCode?: string): boolean {
  try {
    const raw = (getNativeBridge() as { liveActivityState?: () => string | null } | null)?.liveActivityState?.();
    const c = raw ? (JSON.parse(raw) as { fromCode?: string; toCode?: string }) : null;
    return !!(c?.fromCode && c.toCode && fromCode && toCode && (c.fromCode !== fromCode || c.toCode !== toCode));
  } catch {
    return false;
  }
}

export async function refreshLiveActivity(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  void startStayLiveIfDue().catch(() => undefined).then(scheduleStayCards).catch(() => undefined);
  try {
    const bridge = getNativeBridge();
    if (!bridge?.updateLiveActivity) return;
    const raw = await AsyncStorage.getItem(LIVE_PAYLOAD_KEY);
    if (!raw) return;
    let p = JSON.parse(raw) as LivePayload;
    // 1.4.2: keep the weather current (a new day at the hotel, a fresher forecast where you land)
    const fresh = liveWeatherFor(p);
    const wx = fresh && (fresh.wxTemp !== p.wxTemp || fresh.wxSymbol !== p.wxSymbol) ? fresh : null;
    if (p.mode !== 'flight' || !p.departAtMs) {
      if (wx && (await bridge.updateLiveActivity({ ...wx, cardMode: p.mode }))) await AsyncStorage.setItem(LIVE_PAYLOAD_KEY, JSON.stringify({ ...p, ...wx }));
      return;
    }
    if (runningCardIsAnother(p.fromCode, p.toCode)) return;
    // N84: live gate / delay / belt first, so the stage below uses the new departure time
    // compare with what the card really shows, not only the saved copy: a card started (or taken on) from the timetable
    // kept 00:15 / 02:00 while the saved copy already had 00:54 / 02:19, so nothing was ever sent (20 Dec, Duo simulator)
    let shown = p;
    try {
      const raw = (bridge as { liveActivityState?: () => string | null }).liveActivityState?.();
      const c = raw ? (JSON.parse(raw) as { departNew?: string; arriveNew?: string; delayMinutes?: number; liveKnown?: boolean; departAt?: number; arriveAt?: number; gate?: string; baggage?: string; arriveTerminal?: string; cancelled?: boolean }) : null;
      // the card's own take-off and landing too: its countdown kept the timetable 02:00 for a 02:19 landing (20 Dec)
      // and its gate, belt and terminal: the saved copy had 45A while the card showed a dash (AY 145, 29 Dec 2026)
      if (c) shown = { ...p, gate: c.gate, baggage: c.baggage, arriveTerminal: c.arriveTerminal, cancelled: c.cancelled ?? false, departNew: c.departNew ?? '', arriveNew: c.arriveNew ?? '', delayMinutes: c.delayMinutes ?? 0, ...(c.liveKnown ? { liveKnown: true } : {}), ...(c.departAt ? { departAtMs: c.departAt } : {}), ...(c.arriveAt ? { arriveAtMs: c.arriveAt } : {}) };
    } catch {
      // older builds: the saved copy only
    }
    const live = await liveFlightChanges(shown).catch(() => null);
    // nothing new to send, but the card already has the live times: the stage goes by those, not by the timetable (29 Dec 2026)
    const has = shown !== p && (shown.liveKnown || shown.arriveNew) ? { departAtMs: shown.departAtMs, arriveAtMs: shown.arriveAtMs } : {};
    p = { ...p, ...has, ...(wx ?? {}), ...(live?.changes ?? {}) };
    const now = Date.now();
    const dep = p.departAtMs ?? now;
    // a landing time at or before take-off is a bad saved time: never call the flight landed before it leaves
    const arrRaw = p.arriveAtMs ?? p.targetTimestampMs;
    const arrive = arrRaw > dep ? arrRaw : dep + 3 * 3600000;
    const { cardIsOver } = require('./flightFacts') as typeof import('./flightFacts');
    const { downForWidgets, heardForWidgets, planeSays } = require('./planePosition') as typeof import('./planePosition');
    // N367: nothing but a push ever took an old flight's card down, and with none it stayed for Apple's eight hours
    if (p.statusLabel !== 'DEMO' && cardIsOver({ dep, arr: arrRaw > dep ? arrRaw : undefined, landedAt: p.landedAtMs, planeAt: heardForWidgets(p.flightNumber, now)?.at, cancelled: p.cancelled }, now)) {
      await endTripLiveActivity();
      return;
    }
    // (for a while past the landing time too: it may still be up, or its landing not heard yet)
    const hear = () => { if (now > dep && now < arrive + 45 * 60000 && !p.landedAtMs) void (require('./planePosition') as typeof import('./planePosition')).hearForCard(p.flightNumber, p.fromCode, p.toCode, { dep, arr: arrive }).catch(() => undefined); };
    let phase: string | null = null;
    // N367: landed and in the air only when somebody has heard it: "Welcome to London" came up at the landing time of a late flight.
    // Cards from before 1.9.4 have no word for "nothing heard", so they stay "in the air" past the departure time
    const { atLeastVersion } = require('./nativeVersion') as typeof import('./nativeVersion');
    if (p.cancelled) phase = null;
    else if (p.landedAtMs && now > dep) phase = 'landed';
    else if (now < dep && dep - now < 45 * 60000) phase = 'boarding';
    else if (now >= dep && (!atLeastVersion(1, 9, 4) || (p.leftAtMs && p.leftAtMs <= now) || planeSays(p.flightNumber, dep, now) === 'up')) phase = 'air';
    const stage = phase && phase !== p.phase ? phase : null;
    // still on the ground past its time: said again every few minutes, as the words hold for half an hour
    const downNow = !stage && !p.leftAtMs && !p.landedAtMs ? downForWidgets(p.flightNumber, dep, now) ?? live?.downAt : undefined;
    const down = downNow && downNow - (p.downAtMs ?? 0) > 4 * 60000 ? { downAtMs: downNow } : null;
    if (!stage && !live?.changes && !wx && !down) return hear();
    p = { ...p, ...(down ?? {}) };
    const stageAlert =
      stage === 'boarding'
        ? { alertTitle: `Boarding soon · ${p.flightCode ?? ''}`, alertBody: `${p.fromCode ?? ''} → ${p.toCode ?? ''}${p.gate ? ` · Gate ${p.gate}` : ''}` }
        : stage === 'landed'
        ? { alertTitle: `Welcome to ${p.toCity ?? p.toCode ?? 'your destination'}`, alertBody: 'Tap for directions to your hotel' }
        : null;
    // "boarding" already says the gate; a cancelled or late flight is the bigger news
    const alert = live?.changes?.cancelled || live?.changes?.divertedTo || live?.changes?.delayMinutes ? live.alert : stageAlert ?? live?.alert;
    // all of it in ONE update: the native side starts from the card as it was, so "boarding" sent straight after the gate and
    // the new time took them off again (AY 145, 29 Dec 2026)
    if (await bridge.updateLiveActivity({ cardMode: p.mode, ...(wx ?? {}), ...(live?.changes ?? {}), ...(down ?? {}), ...(stage ? { phase: stage } : {}), ...(alert ?? {}) })) {
      if (stage) p = { ...p, phase: stage };
      await AsyncStorage.setItem(LIVE_PAYLOAD_KEY, JSON.stringify(p));
      // Supabase's 5-minute pushes replace the whole card, so give it the new times and delay too; otherwise the
      // next push put the old times back (Oliver 11 Dec: island and Lock Screen disagreed)
      if (live?.changes) void registerLivePush(bridge, p as unknown as LiveActivityPayload);
    }
    hear();
  } catch {
    // never interrupt the app
  }
}

/** N84: the demo's stage buttons move the running Live Activity on (false on builds without updateLiveActivity) */
export async function updateLiveActivityState(payload: Record<string, unknown>): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const bridge = getNativeBridge();
    return bridge?.updateLiveActivity ? await bridge.updateLiveActivity(payload) : false;
  } catch {
    return false;
  }
}

/** true/false when this build can ask iOS whether a StayOdds Live Activity is showing; null on builds that can't. */
export function liveActivityRunningNow(): boolean | null {
  if (Platform.OS !== 'ios') return null;
  try {
    const fn = (getNativeBridge() as { liveActivityRunning?: () => boolean } | null)?.liveActivityRunning;
    return typeof fn === 'function' ? Boolean(fn()) : null;
  } catch {
    return null;
  }
}

/** Takes down a card for a flight more than a day away, started before 24 Dec 2026 ("in 548:41:45"). It starts again by itself on the day. */
export async function endFarOffFlightLive(): Promise<void> {
  if (Platform.OS !== 'ios' || liveActivityRunningNow() !== true) return;
  try {
    const cur = JSON.parse((await AsyncStorage.getItem(LIVE_PAYLOAD_KEY)) || 'null') as LiveActivityPayload | null;
    if (cur?.mode === 'flight' && cur.departAtMs != null && cur.departAtMs - Date.now() > 24 * 3600000) await endTripLiveActivity();
  } catch {
    // leave it
  }
}

export async function endTripLiveActivity(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.endLiveActivity) return false;
    void AsyncStorage.removeItem(LIVE_PAYLOAD_KEY).catch(() => undefined);
    // this card is gone for good (each has its own token): nothing more is sent about it
    const token = (bridge as { liveActivityPushToken?: () => string | null }).liveActivityPushToken?.();
    if (token) void fetch(LIVE_PUSH_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` }, body: JSON.stringify({ action: 'unregister', token }) }).catch(() => undefined);
    return await bridge.endLiveActivity();
  } catch {
    return false;
  }
}

/** N139: can the app move to the outer screen now (Pixel Fold open)? false on builds without it and on other phones */
export async function rearDisplayAvailable(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const b = getNativeBridge();
    return b?.rearDisplayStatus ? (await b.rearDisplayStatus()) === 'available' : false;
  } catch {
    return false;
  }
}

/** N139: show the app on the outer screen (Android asks the person to flip the phone round) */
export async function startRearDisplay(): Promise<boolean> {
  try {
    const b = getNativeBridge();
    return b?.startRearDisplay ? await b.startRearDisplay() : false;
  } catch {
    return false;
  }
}

export function stopRearDisplay(): void {
  try {
    getNativeBridge()?.stopRearDisplay?.();
  } catch {}
}

export async function getMaterialYouPalette(): Promise<MaterialYouPalette | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.getMaterialYouPalette) return null;
    return await bridge.getMaterialYouPalette();
  } catch {
    return null;
  }
}

/**
 * The Android card with its landing on the flight data's timetable. A trip that already held the new landing had the early minutes
 * taken off twice: AM 8 printed 03:29 and counted down to 02:19 (Oliver's Pixel, 29 Dec 2026).
 */
async function onDataClock(p: Record<string, unknown>): Promise<Record<string, unknown>> {
  try {
    const no = p.flightNumber as string | undefined, date = p.flightDate as string | undefined;
    const dep = (p.schedDepartAtMs ?? p.departAtMs) as number | undefined, arr = (p.schedArriveAtMs ?? p.arriveAtMs) as number | undefined;
    if (!no || !date || !dep || !arr || p.statusLabel === 'DEMO' || dep - Date.now() > 24 * 3600000) return p;
    const { fetchLiveFlight, legEnds } = require('./flightStatus') as typeof import('./flightStatus');
    const l = await fetchLiveFlight(no, date, new Date(dep), new Date(arr), false, legEnds(p as Parameters<typeof legEnds>[0]));
    const { dataClockMove } = require('./dataClock') as typeof import('./dataClock');
    const move = dataClockMove(localClock(arr, p.toCode as string | undefined), l?.arrive.scheduled);
    if (!move) return p;
    const by = (v: unknown) => (typeof v === 'string' ? v.replace(/^(\d{1,2}):(\d{2})/, (_m, h, m) => {
      const x = (((+h * 60 + +m + move) % 1440) + 1440) % 1440;
      return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
    }) : v);
    const time = by(p.arriveTime0 ?? p.arriveTime), home = by(p.homeArrive0 ?? p.homeArrive);
    return {
      ...p, schedArriveAtMs: arr + move * 60000,
      ...(typeof p.arriveAtMs === 'number' ? { arriveAtMs: p.arriveAtMs + move * 60000 } : {}),
      ...(time ? { arriveTime: time, arriveTime0: time } : {}), ...(home ? { homeArrive: home, homeArrive0: home } : {}),
    };
  } catch {
    return p;
  }
}

/** the flight Android's card is following (hidden = swiped away), or null */
export function androidFlightOn(): { fromCode?: string; flightDate?: string; departAtMs?: number; arriveAtMs?: number; hidden?: boolean } | null {
  try {
    const raw = (getNativeBridge() as { liveFlightState?: () => string | null } | null)?.liveFlightState?.();
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** a card already up with the minutes taken off twice is put right when the app opens (29 Dec 2026) */
export async function healAndroidFlightCard(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const raw = (getNativeBridge() as { liveFlightState?: () => string | null } | null)?.liveFlightState?.();
    const cur = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    // swiped away stays away
    if (!cur || cur.hidden || !(Number(cur.arriveAtMs) > Date.now() - 6 * 3600000)) return;
    const right = await onDataClock(cur);
    // a card put up before 30 Dec 2026 opened the Flights page, not its own flight
    const link = cur.flightNumber && cur.statusLabel !== 'DEMO' ? openFlightLink({ carrier: String(cur.flightNumber), date: cur.flightDate ? String(cur.flightDate) : undefined }) : cur.deepLink;
    if (right.schedArriveAtMs === cur.schedArriveAtMs && link === cur.deepLink) return;
    right.deepLink = link;
    delete right.register;
    await startAndroidLiveFlightNotification(right as Parameters<typeof startAndroidLiveFlightNotification>[0]);
  } catch {
    // the server's next push still comes
  }
}

export async function startAndroidLiveFlightNotification(payload: {
  title: string;
  subtitle: string;
  hasStarlink?: boolean;
  /** when set, the notification shows a live countdown to this time */
  targetTimestampMs?: number;
  deepLink?: string;
  /** Android 16+ builds (1.3): the flight as a progress bar with a plane; older builds ignore these */
  flightCode?: string;
  fromCode?: string;
  toCode?: string;
  departTime?: string;
  arriveTime?: string;
  departAtMs?: number;
  arriveAtMs?: number;
  homeArrive?: string;
  imageKey?: string;
  tripName?: string;
  statusLabel?: string;
  /** 1.3.0: bundled airline logo (airline_tg) as the notification's large icon */
  airlineLogoKey?: string;
  aircraftLogoKey?: string;
  aircraft?: string;
  /** 1.8.8: the airline's own plane, the card's picture in the air */
  planePhoto?: string;
  /** N92: laid out like the iPhone card (Departs · to Reykjavik · Terminal · Gate · Seat, then Welcome to …) */
  toCity?: string;
  terminal?: string;
  gate?: string;
  seat?: string;
  hotelName?: string;
  /** N169: for the server's flight updates over Google push */
  flightNumber?: string;
  flightDate?: string;
  schedDepartAtMs?: number;
  schedArriveAtMs?: number;
  /** N250: the plane's place, height, speed and more, as JSON text */
  plane?: string;
}): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.startLiveFlightNotification) return false;
    payload = (await onDataClock(payload as Record<string, unknown>)) as typeof payload;
    const ok = await bridge.startLiveFlightNotification({ ...payload, words: androidCardWords() });
    if (ok) {
      void AsyncStorage.setItem(ANDROID_CARD_KEY, JSON.stringify(payload)).catch(() => undefined);
      void registerAndroidFlightPush(bridge, payload as unknown as Record<string, unknown>);
    }
    return ok;
  } catch {
    return false;
  }
}

export async function endAndroidLiveFlightNotification(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.endLiveFlightNotification) return false;
    return await bridge.endLiveFlightNotification();
  } catch {
    return false;
  }
}

/**
 * Android 12+ wallpaper colours (Material You). Read once per launch and shared, so the tab bar can
 * pick up the phone's own accent. Returns null on iOS, older Android, or builds without the bridge.
 */
let materialYouPromise: Promise<MaterialYouPalette | null> | null = null;
export function loadMaterialYouPalette(): Promise<MaterialYouPalette | null> {
  if (!materialYouPromise) materialYouPromise = getMaterialYouPalette();
  return materialYouPromise;
}

/**
 * N39 (next iOS build): tells the native map how much of its bottom edge our glass sheet covers, so Apple's Maps logo
 * and Legal link stay visible just above it (Apple Maps terms + HIG). Returns true when the native map honours it, so
 * callers can stop adding their own bottom padding and avoid counting the sheet twice.
 */
let lastMapInset = -1;
export function mapLegalInsetSupported(): boolean {
  if (Platform.OS !== 'ios') return false;
  const bridge = getNativeBridge() as { mapLegalInsetV1?: () => boolean } | null;
  return typeof bridge?.mapLegalInsetV1 === 'function';
}
/** the bottom inset the screens asked for; the native map gets 0 while a side panel's leading inset is on */
let bottomWanted = 0;
function applyMapInset(points: number): void {
  if (!mapLegalInsetSupported()) return;
  bottomWanted = Math.max(0, Math.round(points));
  pushMapBottomInset();
}
function pushMapBottomInset(): void {
  // N132: with a full-height side panel on the left, Apple's mark goes in the bottom corner right of it (the leading
  // inset), so a bottom inset the height of that panel would only float it mid-screen
  const v = leadingNow > 0 ? 0 : bottomWanted;
  if (v === lastMapInset) return;
  lastMapInset = v;
  try {
    (getNativeBridge() as { setMapBottomInset?: (p: number) => void } | null)?.setMapBottomInset?.(v);
  } catch {}
  // the native map only reads the inset when it redraws: maps on screen re-render so Apple's mark moves at once
  // (QA 12 Dec, final: with the Around panel open the Maps logo and Legal stayed under it)
  for (const cb of insetListeners) {
    try {
      cb(v);
    } catch {}
  }
}
const insetListeners = new Set<(v: number) => void>();
/** told whenever the shared Apple map bottom inset changes; returns the unsubscribe */
export function onMapInsetChange(cb: (v: number) => void): () => void {
  insetListeners.add(cb);
  return () => {
    insetListeners.delete(cb);
  };
}
/** the bottom inset the native Apple map was last told (0 when none): MapKit centres its camera in the part above it */
export function currentMapBottomInset(): number {
  return mapLegalInsetSupported() ? Math.max(0, lastMapInset) : 0;
}
export function setMapBottomInset(points: number): void {
  // while a full-frame map is open (holdMapInsetClear), the screen underneath only updates what comes back afterwards
  if (insetHolds > 0) {
    insetAfterHolds = Math.max(0, Math.round(points));
    return;
  }
  applyMapInset(points);
}

/**
 * A map with nothing over its bottom edge (the directions sheet, the flight board, the airport map) opens on top of a
 * screen that may have told the native map to keep its bottom 300+ points clear for a sheet. The inset is shared by
 * every Apple map, so such a map fitted its route into the top third only (Oliver's Duo, 11 Dec 2026: an 11-mile route
 * as a squiggle under the logo plate, Legal a third of the way down). Call this before the map mounts: it clears the
 * inset and gives back a function that puts the screen underneath's value back when the last such map goes away.
 */
let insetHolds = 0;
let insetAfterHolds = 0;
/** while a full-frame map holds the inset (holdMapInsetClear), it may still keep Apple's Legal mark clear of its own
 * bottom panel (final test 12 Dec, iPhone: Maps logo and Legal under the Around board's panel) */
export function setHeldMapInset(points: number): void {
  if (insetHolds > 0) applyMapInset(points);
}
export function holdMapInsetClear(): () => void {
  if (insetHolds === 0) {
    insetAfterHolds = bottomWanted;
    leadingAfterHolds = leadingNow;
  }
  insetHolds += 1;
  applyLeadingInset(0);
  applyMapInset(0);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    insetHolds = Math.max(0, insetHolds - 1);
    if (insetHolds === 0) {
      applyLeadingInset(leadingAfterHolds);
      applyMapInset(insetAfterHolds);
    }
  };
}

/**
 * N132 (next iOS build): on iPad landscape and the open Duo a full-height side panel covers the map's left edge. The
 * native map keeps that many points on its leading side out of its safe area, so MapKit centres the globe and every
 * fly-to in the open part right of the panel and puts Apple's logo and Legal link in the corner beside it. 0 when
 * there is no side panel (phones, portrait sheets). Shared by every Apple map, like the bottom inset.
 */
let leadingNow = 0;
let lastLeadingSent = -1;
let leadingAfterHolds = 0;
export function mapLeadingInsetSupported(): boolean {
  if (Platform.OS !== 'ios') return false;
  const bridge = getNativeBridge() as { mapLeadingInsetV1?: () => boolean } | null;
  return typeof bridge?.mapLeadingInsetV1 === 'function';
}
function applyLeadingInset(points: number): void {
  if (!mapLeadingInsetSupported()) return;
  const v = Math.max(0, Math.round(points));
  const changed = v !== leadingNow;
  leadingNow = v;
  if (v !== lastLeadingSent) {
    lastLeadingSent = v;
    try {
      (getNativeBridge() as { setMapLeadingInset?: (p: number) => void } | null)?.setMapLeadingInset?.(v);
    } catch {}
  }
  // the bottom inset the native map gets depends on it (pushMapBottomInset)
  pushMapBottomInset();
  if (!changed) return;
  for (const cb of leadingListeners) {
    try {
      cb(v);
    } catch {}
  }
}
const leadingListeners = new Set<(v: number) => void>();
/** told whenever the shared Apple map leading inset changes; returns the unsubscribe */
export function onMapLeadingInsetChange(cb: (v: number) => void): () => void {
  leadingListeners.add(cb);
  return () => {
    leadingListeners.delete(cb);
  };
}
/** the leading inset the native Apple map was last told (0 when none): MapKit centres its camera right of it */
export function currentMapLeadingInset(): number {
  return mapLeadingInsetSupported() ? leadingNow : 0;
}
export function setMapLeadingInset(points: number): void {
  // while a full-frame map is open (holdMapInsetClear), the screen underneath only updates what comes back afterwards
  if (insetHolds > 0) {
    leadingAfterHolds = Math.max(0, Math.round(points));
    return;
  }
  applyLeadingInset(points);
}

/** the native bridge for lib/flightStatus (N141), without an import cycle */
export function getNativeBridgeForFlights(): unknown {
  try {
    return getNativeBridge();
  } catch {
    return null;
  }
}

/**
 * N169: hand the flight to Supabase with this phone's Google push token, so the live flight notification gets the
 * delay, gate and new times every few minutes, also on plane messaging Wi-Fi. Off until the Firebase keys are in
 * lib/brand.ts and the build has fcmToken.
 */
const ANDROID_CARD_KEY = 'stayodds_live_card_android_v1';
/** live times were just bought: tell our server again about the flight card already showing (lib/flightPlus.ts) */
export async function registerRunningCard(): Promise<void> {
  const bridge = getNativeBridge();
  if (!bridge) return;
  const p = JSON.parse((await AsyncStorage.getItem(Platform.OS === 'ios' ? LIVE_PAYLOAD_KEY : ANDROID_CARD_KEY)) || 'null') as LivePayload | null;
  if (!p || (Platform.OS === 'ios' && p.mode !== 'flight') || !((p.arriveAtMs ?? p.targetTimestampMs ?? 0) > Date.now())) return;
  if (Platform.OS === 'ios') await registerLivePush(bridge, p as unknown as LiveActivityPayload);
  else await registerAndroidFlightPush(bridge, p as unknown as Record<string, unknown>);
}

/** what the server needs to follow a flight for this phone's card (everything but the phone's own push token) */
async function androidSignUp(p: Record<string, unknown>): Promise<Record<string, unknown>> {
  const plus = await cardPlus(flightPlusKey(p.flightNumber as string | undefined, p.flightDate as string | undefined));
  return {
    action: 'register_android',
    departAt: p.departAtMs ?? null,
    arriveAt: p.arriveAtMs ?? null,
    targetAt: p.arriveAtMs ?? p.targetTimestampMs ?? p.departAtMs,
    state: {
      ...plus,
      flightNumber: p.flightNumber ?? null,
      flightDate: p.flightDate ?? null,
      yours: (require('./flightStatus') as typeof import('./flightStatus')).manualForServer(p.flightNumber as string | undefined, p.flightDate as string | undefined),
      // N367: 1.9.4+ says "Landed" and clears its card by itself, so the server need not hold words back from it
      ...((require('./nativeVersion') as typeof import('./nativeVersion')).atLeastVersion(1, 9, 4) ? { facts: true } : {}),
      schedDepartAt: p.schedDepartAtMs ?? p.departAtMs ?? null,
      schedArriveAt: p.schedArriveAtMs ?? p.arriveAtMs ?? null,
      departDue: localClock((p.schedDepartAtMs ?? p.departAtMs) as number | null, p.fromCode as string | null),
      landDue: localClock((p.schedArriveAtMs ?? p.arriveAtMs) as number | null, p.toCode as string | null),
      fromCode: p.fromCode ?? null,
      toCode: p.toCode ?? null,
      gate: p.gate ?? null,
      homeArrive: p.homeArrive ?? null,
    },
  };
}

/** the notification's words in the app's language, with {time}, {n}, {city} and {hotel} left for the phone to fill in */
function androidCardWords(): string {
  const w: Record<string, string> = {
    yourFlight: 'Your flight', late: '{time} late', terminal: 'Terminal {n}', departs: 'Departs {time}', gate: 'Gate {n}', seat: 'Seat {n}', belt: 'Belt {n}',
    cancelled: 'Cancelled', cancelledMore: 'Check the airline app for your new flight', toCity: 'to {city}', boarding: 'Boarding soon', lands: 'Lands {time}',
    inAir: 'In the air', onTheWay: 'On the way to {hotel}', welcome: 'Welcome to {city}', landed: 'Landed', landedAt: 'Landed {time}', next: 'Next: {hotel}',
    inDay: 'in 1 day', inDays: 'in {n} days', checkInAt: 'Check in at {hotel}', checkOut: 'Check out by {time}', night: 'Night {n} of {total}', from: 'From {time}',
    oneNight: '1 night', nights: '{n} nights',
    leaves: 'Leaves {time}', onTime: 'On time', noGate: 'Gate not shown yet', goGate: 'Go to gate {n}', newGate: 'New gate {n}', wasGate: 'was {n}', bags: 'Bags on belt {n}', gateSign: 'Gate', beltSign: 'Belt',
    waiting: 'Waiting to take off', dueLand: 'Due to land {time}', landingNow: 'Landing now', diverted: 'Diverted', divertedTo: 'Diverted to {city}',
    oneMinute: '1 minute', minutes: '{n} minutes', hours: '{h} hr', hourMin: '{h} hr {m} min',
  };
  return JSON.stringify(Object.fromEntries(Object.entries(w).map(([k, v]) => [k, t(v)])));
}

export type AndroidFlightCard = Parameters<typeof startAndroidLiveFlightNotification>[0];
/** N257: the phone starts these cards by itself (LiveSchedule.kt). Builds before 1.7.12 can't: false */
export function androidStartsCards(): boolean {
  return Platform.OS === 'android' && typeof (getNativeBridge() as { setLiveSchedule?: unknown } | null)?.setLiveSchedule === 'function';
}
/**
 * N257: hand the phone the flights and stays still to come. Saved on the phone only: its own alarms start each card, and a
 * flight signs up for live updates when its card starts, as it always has.
 */
export async function saveAndroidLiveSchedule(flights: { id: string; startAtMs: number; done: boolean; card: AndroidFlightCard }[], tripNames: Record<string, string>, on = true): Promise<void> {
  const bridge = getNativeBridge() as unknown as { setLiveSchedule?: (json: string) => Promise<boolean>; setFirebaseConfig?: (a: string, k: string, pr: string, s: string) => void } | null;
  if (!bridge?.setLiveSchedule) return;
  const fb = (BRAND as { firebaseAndroid?: { appId: string; apiKey: string; projectId: string; senderId: string } }).firebaseAndroid;
  if (fb?.appId) bridge.setFirebaseConfig?.(fb.appId, fb.apiKey, fb.projectId, fb.senderId);
  const words = androidCardWords();
  const list = await Promise.all(flights.map(async (f) => ({
    id: f.id,
    startAtMs: f.startAtMs,
    departAtMs: f.card.departAtMs,
    done: f.done,
    payload: { ...f.card, words },
    register: { url: LIVE_PUSH_URL, key: BRAND.supabasePublishableKey, body: JSON.stringify(await androidSignUp(f.card as unknown as Record<string, unknown>)) },
  })));
  const all = JSON.parse((await AsyncStorage.getItem(STAY_SCHEDULE_KEY)) || '{}') as Record<string, { name: string; rows: StayRow[] }>;
  const today = new Date();
  const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  // asked for with the hotel's own button: a new name, so an old swipe doesn't hide it, and an earlier stay doesn't stand in front
  const hand = JSON.parse((await AsyncStorage.getItem(ANDROID_STAY_HAND)) || 'null') as { id: string; checkIn: string; n: number } | null;
  const stays = Object.entries(all)
    .filter(([id]) => id !== 'trip_showcase_asia_maldives' && (!Object.keys(tripNames).length || tripNames[id]))
    // "Night 2 of 3" waits until the phone is on the hotel's clock, as on iPhone: it came up with QF 2 still over Asia (1 Jan 2027)
    .flatMap(([id, trip]) => trip.rows.filter((r) => r.checkIn && r.checkOut >= ymd && (r.checkIn >= ymd || onHotelsClock(r, today) || hand?.id === `${id}:${baseHotelId(r.hotelId)}:${r.checkIn}`)).map((r) => ({
      id: `${id}:${baseHotelId(r.hotelId)}:${r.checkIn}`,
      name: r.name,
      place: r.location || '',
      trip: tripNames[id] || trip.name,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      nights: r.nights,
      link: `stayodds://hotel/${encodeURIComponent(r.hotelId)}`,
      imageKey: widgetImageKey(r.hotelId),
      logoKey: widgetLogoKey(lastArgs?.hotels.find((x) => x.id === r.hotelId)?.brand, r.hotelId) ?? '',
      words,
    })))
    // cards switched off in Settings: only the one asked for by hand
    .filter((x) => on || x.id === hand?.id)
    .filter((x, _i, list) => !hand || x.checkIn >= hand.checkIn || !list.some((y) => y.id === hand.id))
    .map((x) => (hand && x.id === hand.id ? { ...x, id: `${x.id}#${hand.n}` } : x))
    .sort((a, b) => (a.checkIn < b.checkIn ? -1 : 1))
    .slice(0, 12);
  const json = JSON.stringify({ flights: list, stays, on });
  // every time, even unchanged: notifications may have been switched on since, and this sets the cards going
  await bridge.setLiveSchedule(json);
}

async function registerAndroidFlightPush(bridge: NativeBridge, p: Record<string, unknown>): Promise<void> {
  const fb = (BRAND as { firebaseAndroid?: { appId: string; apiKey: string; projectId: string; senderId: string } }).firebaseAndroid;
  const b = bridge as unknown as { setFirebaseConfig?: (a: string, k: string, pr: string, s: string) => void; fcmToken?: () => Promise<string | null> };
  if (!fb?.appId || !b.setFirebaseConfig || !b.fcmToken) return;
  try {
    b.setFirebaseConfig(fb.appId, fb.apiKey, fb.projectId, fb.senderId);
    const token = await b.fcmToken();
    if (!token) return;
    await fetch(LIVE_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` },
      body: JSON.stringify({ ...(await androidSignUp(p)), token }),
    });
  } catch {}
}

function addMinutesIso(iso: string, mins: number): string {
  const t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +iso.slice(11, 13), +iso.slice(14, 16)) + mins * 60_000;
  return new Date(t).toISOString().slice(0, 16);
}
