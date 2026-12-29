/**
 * Apple Wallet "stay passes" (build 1.3.5+). A booked stay in a trip becomes a Wallet pass on the app's soft peach:
 * the hotel photo (the same one the app shows), its logo, check-in and check-out in hotel time, StayOdds %, and the
 * booking details the traveller imported (lib/stayBookings.ts: confirmation number, room, guests, price, booking
 * site, hotel phone and address). Only details that exist are sent; nothing is made up. It shows on the Lock Screen
 * on check-in day and near the hotel.
 *
 * The pass is signed by the wallet-pass Supabase Edge Function (supabase/functions/wallet-pass): the signing key
 * stays in the function's secrets and never comes to the phone. The app sends the stay, gets the .pkpass back and
 * hands it to Apple's "Add to Wallet" sheet (modules/stayodds-wallet).
 *
 * iPhone only. Older builds (this JS reaches them over the air) have no StayOddsWallet module, so the button hides.
 * Android (14 Dec 2026): the same passes as Google Wallet passes. The function stores the pass with Google and sends
 * back a "Save to Google Wallet" link, which opens Google Wallet (or the browser). No native code, so it reaches
 * every Android build over the air.
 */
import { Linking, Platform } from 'react-native';
import { airportByCode, airportTimeZone, deviceTimeZone, localTimeToDate, nearestAirport } from './airports';
import { AIRLINE_LOGO_ASSETS } from './airlineLogoAssets';
import { airlineProgrammeForCode, airlineStatuses, allianceTierFor, type AirlineProgramme, type AirlineStatus } from './airlineStatus';
import { BRAND } from './brand';
import { CARD_PHOTO_ASSETS } from './bundledMedia';
import { normalizeBrandName } from './insights';
import { estimatePoints, parseMoney, programmeForHotel, statusFor, tierShortName, type LoyaltyStatus, type PointsEstimate, type Programme } from './loyalty';
import { HOTEL_LOGO_ASSETS } from './hotelLogos';
import { computeStayOdds } from './scoring';
import { stayBookingFor, type StayBooking } from './stayBookings';
import { localHotelName } from './travelExtras';
import { baseHotelId, type TransportLeg } from './tripExport';
import type { Hotel } from './types';
import { widgetLogoKey } from './widgetSync';
import { BRAND_LOGO_ASSETS } from './bundledMedia';
import { cardLayout, programmeLogo } from './programmeCards';
import { statusColours } from './statusCards';

type NativeWallet = {
  /** iPhone 1.7.11+: Apple's own "Add to Apple Wallet" button is in this build */
  officialButton?: boolean;
  canAddPasses?: () => Promise<boolean>;
  addPass?: (base64: string) => Promise<string>;
  /** Android 1.5.8+ (N204): Google Wallet's own sheet for a server-signed pass */
  savePassesJwt?: (jwt: string) => Promise<string>;
  canSaveGooglePasses?: () => Promise<boolean>;
};

/** 'opened': Android handed the pass to Google Wallet, which says itself whether it was saved */
export type WalletResult = 'added' | 'cancelled' | 'exists' | 'invalid' | 'busy' | 'unavailable' | 'error' | 'offline' | 'opened';

/** Android: passes go to Google Wallet through a link, no module needed */
export const googleWallet = Platform.OS === 'android';

const ENDPOINT = `${BRAND.supabaseUrl}/functions/v1/wallet-pass`;

let cached: NativeWallet | null | undefined;
function mod(): NativeWallet | null {
  if (cached !== undefined) return cached;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsWallet') as NativeWallet | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

/** This build can show Apple's own Add to Apple Wallet button */
export function officialWalletButton(): boolean {
  return mod()?.officialButton === true;
}

/** This build can add passes: iPhone 1.3.5+ (the Wallet module) and every Android build (Google Wallet). */
export function walletPassesSupported(): boolean {
  if (googleWallet) return true;
  const m = mod();
  return Boolean(m?.addPass && m?.canAddPasses);
}

let canAdd: Promise<boolean> | null = null;
/** The phone can add passes right now (Wallet there and not restricted). Asked once per session. */
export function canAddWalletPasses(): Promise<boolean> {
  if (!walletPassesSupported()) return Promise.resolve(false);
  if (googleWallet) return Promise.resolve(true);
  if (!canAdd) {
    canAdd = (mod()!.canAddPasses!() as Promise<boolean>).then(Boolean).catch(() => false);
  }
  return canAdd;
}

export interface WalletStay {
  hotel: Pick<Hotel, 'id' | 'name' | 'location' | 'country' | 'lat' | 'lng' | 'brand' | 'thumbnail'> & Partial<Hotel>;
  /** YYYY-MM-DD */
  checkIn: string;
  checkOut: string;
  tripName?: string | null;
  bookingRef?: string | null;
  /** details from the imported confirmation (looked up by addStayToWallet when not given) */
  booking?: Partial<StayBooking> | null;
  /** the hotel's street address in the local language, for a taxi (lib/travelExtras.ts), when known */
  localAddress?: string | null;
  /** the traveller's status in the hotel's programme and the points estimate (filled in by addStayToWallet) */
  loyalty?: { programme: Programme | null; status: LoyaltyStatus | null; estimate: PointsEstimate | null } | null;
  /** hotel time, HH:mm (defaults 15:00 and 12:00; the pass says these are the usual times) */
  checkInTime?: string;
  checkOutTime?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Both dates there and the stay at least one night long: the button only shows for these. */
export function stayHasDates(checkIn?: string | null, checkOut?: string | null): boolean {
  return Boolean(checkIn && checkOut && DATE.test(checkIn) && DATE.test(checkOut) && checkOut > checkIn);
}

/** The hotel's clock: the time zone of its nearest airport (the same guess the flight board uses), else the phone's. */
function hotelZone(lat?: number, lng?: number): string {
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
    const z = airportTimeZone(nearestAirport(lat, lng, 400)?.code);
    if (z) return z;
  }
  return deviceTimeZone();
}

/** Which logo the pass carries: the hotel's own (sharp copy on stayodds.com, or the bundled one), else its brand's. */
function logoFor(hotel: WalletStay['hotel']): { logoPath?: string; logoPng?: string; logoPaths?: string[] } {
  const id = baseHotelId(hotel.id);
  const own = HOTEL_LOGO_ASSETS[id];
  // every logo we could use, best first; the function takes the first one it can read, so the top of the pass always
  // carries the hotel's or its brand's logo when StayOdds has one (the StayOdds mark only when there is none)
  const paths: string[] = [];
  if (own?.hd) paths.push(`/assets/hotel-logos-hd/${id}.png`);
  const brandPath = (name?: string | null) => {
    const key = name ? widgetLogoKey(name, null) : undefined;
    return key?.startsWith('logo_') ? `/assets/brand-logos/${key.slice(5).replace(/_/g, '-')}.png` : undefined;
  };
  let normalised: string | undefined;
  try {
    normalised = normalizeBrandName(hotel as Hotel);
  } catch {
    normalised = undefined;
  }
  for (const pth of [brandPath(hotel.brand), brandPath(normalised)]) if (pth && !paths.includes(pth)) paths.push(pth);
  const png = own?.uri?.startsWith('data:image/png;base64,') ? own.uri.slice('data:image/png;base64,'.length) : undefined;
  return { ...(paths[0] ? { logoPath: paths[0] } : {}), ...(paths.length > 1 ? { logoPaths: paths } : {}), ...(png && !own?.hd ? { logoPng: png } : {}) };
}

/** The hotel's loyalty programme, the traveller's saved status in it, the stay's price and the points estimate. */
export async function stayLoyalty(stay: WalletStay, booking?: Partial<StayBooking> | null) {
  const programme = programmeForHotel(stay.hotel);
  const status = await statusFor(programme?.id);
  const b = booking === undefined ? await stayBookingFor(baseHotelId(stay.hotel.id), stay.checkIn) : booking;
  const price = parseMoney(b?.price) || (b?.paidAmount && b.paidCurrency ? { amount: b.paidAmount, currency: b.paidCurrency } : null);
  const estimate = programme ? await estimatePoints(stay.hotel, price, status).catch(() => null) : null;
  return { programme, status, price, estimate, booking: b ?? null };
}

/** Status and points for the pass: only for the hotel's own programme, only what the traveller saved. */
function loyaltyFields(stay: WalletStay): Record<string, unknown> {
  const l = stay.loyalty;
  const out: Record<string, unknown> = {};
  const b = stay.booking || {};
  if (!b.price && b.paidAmount && b.paidCurrency) {
    try {
      out.price = new Intl.NumberFormat('en-GB', { style: 'currency', currency: b.paidCurrency, maximumFractionDigits: 2 }).format(b.paidAmount);
    } catch {
      out.price = `${b.paidCurrency} ${b.paidAmount}`;
    }
  }
  if (!l?.programme) return out;
  out.programme = l.programme.name;
  out.programmeShort = l.programme.short;
  if (l.programme.site) out.programmeSite = l.programme.site;
  if (l.status) {
    if (l.status.tier) {
      out.loyaltyTier = l.status.tier;
      out.loyaltyTierShort = tierShortName(l.programme, l.status.tier);
    }
    if (l.status.number) out.loyaltyNumber = l.status.number;
  }
  if (l.estimate) {
    out.pointsEstimate = l.estimate.points;
    out.pointsName = l.estimate.pointsName;
  }
  return out;
}

/** The JSON the wallet-pass function takes (exported for checks). */
export function walletPassRequest(stay: WalletStay): Record<string, unknown> {
  const h = stay.hotel;
  let odds: number | null = null;
  try {
    odds = computeStayOdds(h as Hotel).greatStayOdds ?? null;
  } catch {
    odds = null;
  }
  const id = baseHotelId(h.id);
  // the photo the app shows: its bundled card photo first (also on stayodds.com), then the hotel's own listing photo
  const thumb = typeof h.thumbnail === 'string' && /^https:\/\//i.test(h.thumbnail) && !h.thumbnail.includes('/placeholders/') ? h.thumbnail : undefined;
  const photos = [CARD_PHOTO_ASSETS[id] ? `${BRAND.stayOddsUrl}assets/card-photos/${id}.webp` : undefined, thumb].filter(Boolean) as string[];
  const b = stay.booking || {};
  return {
    hotelId: id,
    hotelName: h.name,
    location: h.location,
    country: h.country,
    lat: h.lat,
    lng: h.lng,
    timeZone: hotelZone(h.lat, h.lng),
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    checkInTime: stay.checkInTime,
    checkOutTime: stay.checkOutTime,
    stayOdds: odds,
    tripName: stay.tripName || undefined,
    bookingRef: stay.bookingRef || b.bookingRef || undefined,
    roomType: b.roomType || undefined,
    guests: b.guests || undefined,
    price: b.price || undefined,
    bookedVia: b.bookedVia || undefined,
    hotelPhone: b.hotelPhone || undefined,
    hotelAddress: b.hotelAddress || undefined,
    localAddress: stay.localAddress || undefined,
    ...loyaltyFields(stay),
    photoUrl: photos[0],
    photoUrls: photos.length > 1 ? photos : undefined,
    ...logoFor(h),
  };
}

/**
 * Makes the pass and shows Apple's "Add to Wallet" sheet. "exists" means it was already in Wallet (Wallet opens on
 * it). Never throws.
 */
export async function addStayToWallet(stay: WalletStay): Promise<WalletResult> {
  if (!walletPassesSupported() || !stayHasDates(stay.checkIn, stay.checkOut)) return 'unavailable';
  // what the traveller imported for this stay, and the local-language address (both quick and optional)
  const id = baseHotelId(stay.hotel.id);
  const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
    Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
  const [booking, local] = await Promise.all([
    stay.booking !== undefined ? Promise.resolve(stay.booking) : withTimeout(stayBookingFor(id, stay.checkIn), 1500),
    stay.localAddress !== undefined || !Number.isFinite(stay.hotel.lat) || !Number.isFinite(stay.hotel.lng)
      ? Promise.resolve(null)
      : withTimeout(localHotelName({ id, name: stay.hotel.name, location: stay.hotel.location, country: stay.hotel.country, lat: stay.hotel.lat, lng: stay.hotel.lng }), 2500),
  ]);
  const loyalty = await stayLoyalty(stay, booking ?? stay.booking ?? null).catch(() => null);
  const full: WalletStay = { ...stay, booking: booking ?? stay.booking ?? null, localAddress: stay.localAddress ?? local?.address ?? null, loyalty };
  return requestAndAdd(walletPassRequest(full));
}

/** Sends a pass request to the wallet-pass function and shows Apple's "Add to Wallet" sheet. Never throws. */
async function requestAndAdd(body: Record<string, unknown>): Promise<WalletResult> {
  const m = mod();
  if (!googleWallet && !m?.addPass) return 'unavailable';
  let base64: string | undefined;
  let saveUrl: string | undefined;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        apikey: BRAND.supabasePublishableKey,
        Authorization: `Bearer ${BRAND.supabasePublishableKey}`,
      },
      body: JSON.stringify(googleWallet ? { ...body, wallet: 'google' } : body),
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return 'error';
    const json = (await res.json()) as { pass?: string; saveUrl?: string };
    base64 = json.pass;
    saveUrl = json.saveUrl;
  } catch {
    return 'offline';
  }
  if (googleWallet) {
    if (!saveUrl || !saveUrl.startsWith('https://pay.google.com/')) return 'error';
    // N204: Google Wallet's sheet over the app (1.5.8+); the browser link below if that can't be done
    const jwt = saveUrl.split('/gp/v/save/')[1];
    // only when Google Wallet can save here (Play services up to date, a Google account on the phone): otherwise
    // the sheet would close at once with nothing shown, so the link handles it (it explains what is missing)
    const sheetReady = jwt && m?.savePassesJwt ? await m.canSaveGooglePasses?.().catch(() => false) : false;
    if (jwt && sheetReady && m?.savePassesJwt) {
      try {
        const t0 = Date.now();
        const r = await m.savePassesJwt(jwt);
        // a 'cancelled' inside 1.5 s means Google closed the sheet before anyone saw it (no account, Wallet not
        // set up): use the link, which tells the traveller what to do. A real tap on Cancel takes longer.
        if (r === 'added' || r === 'busy' || (r === 'cancelled' && Date.now() - t0 > 1500)) return r;
      } catch {
        // fall through to the link
      }
    }
    try {
      await Linking.openURL(saveUrl);
      return 'opened';
    } catch {
      return 'error';
    }
  }
  if (!base64 || !m?.addPass) return 'error';
  try {
    const r = await m.addPass(base64);
    return (['added', 'cancelled', 'exists', 'invalid', 'busy', 'unavailable'] as const).includes(r as never) ? (r as WalletResult) : 'error';
  } catch {
    return 'error';
  }
}

/** The airline's logo bundled in the app, as base64 PNG (for the top of the card). */
async function airlineLogoPng(code?: string | null): Promise<string | undefined> {
  const c = (code || '').trim().toUpperCase().slice(0, 2);
  const a = c ? AIRLINE_LOGO_ASSETS[c] : undefined;
  return a ? bundledPng(a.src) : undefined;
}

/** The programme's own logo ("Royal Club"), when we have it. */
async function programmeLogoPng(kind: 'hotel' | 'air', id: string): Promise<string | undefined> {
  const l = programmeLogo(kind, id);
  return l ? bundledPng(l) : undefined;
}

/** A picture that ships in the app, as base64 PNG. */
async function bundledPng(src: number | { uri: string }): Promise<string | undefined> {
  // the small logos are already text inside the app
  if (typeof src !== 'number') return src.uri.split(',')[1];
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Asset } = require('expo-asset');
    const asset = Asset.fromModule(src);
    if (!asset.localUri) await asset.downloadAsync();
    const uri: string | null = asset.localUri ?? null;
    if (!uri) return undefined;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system');
    const b64: string = await new File(uri).base64();
    return b64 && b64.length < 380_000 ? b64 : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The traveller's own airline status card for Wallet: their tier, number and alliance level, in the tier's colour,
 * with the airline's logo. It says on the card that it was made in StayOdds and isn't issued by the airline.
 */
export async function addStatusCardToWallet(p: AirlineProgramme, status: AirlineStatus): Promise<WalletResult> {
  if (!status.tier) return 'unavailable';
  return requestAndAdd({
    kind: 'status',
    airline: p.airline,
    airlineName: p.airlineName,
    programme: p.programme,
    tier: status.tier,
    number: status.number,
    name: status.name,
    alliance: p.alliance,
    allianceTier: allianceTierFor(p, status.tier),
    logoPng: (await programmeLogoPng('air', p.id)) ?? (await airlineLogoPng(p.airline)),
    logoKey: `air-${p.id}`,
    layout: cardLayout('air', p.id),
    ...statusColours('air', p.id, status.tier),
  });
}

/** The same card for a hotel programme (Marriott Bonvoy Titanium), in that tier's own colour. */
export async function addHotelStatusCardToWallet(p: Programme, status: LoyaltyStatus): Promise<WalletResult> {
  if (!status.tier) return 'unavailable';
  const logo = p.logo ? BRAND_LOGO_ASSETS[p.logo] : undefined;
  return requestAndAdd({
    kind: 'status',
    hotel: true,
    airlineName: p.name,
    programme: p.name,
    tier: status.tier,
    number: status.number,
    name: status.name,
    logoPng: (await programmeLogoPng('hotel', p.id)) ?? (logo ? await bundledPng(logo) : undefined),
    logoKey: `hotel-${p.id}`,
    layout: cardLayout('hotel', p.id),
    ...statusColours('hotel', p.id, status.tier),
  });
}

/** what the flight Passport card shows: only totals and country codes leave the phone, never the flights */
export interface WalletPassport {
  period: string;
  title: string;
  stats: { label: string; value: string }[];
  countries: string[];
  countriesLabel: string;
  countryNames: string;
  about: string;
}
const PASSPORT_ID = 'stayodds_wallet_passport_id';

let passportReady: Promise<boolean> | null = null;
/** the pass maker can make Passport cards (it says so itself, so the button only shows once that is live) */
export function passportCardReady(): Promise<boolean> {
  return (passportReady ??= fetch(ENDPOINT, { headers: { apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` } })
    .then((r) => r.json())
    .then((j: { ok?: boolean; kinds?: string[] }) => !!j.ok && !!j.kinds?.includes('passport'))
    .catch(() => {
      passportReady = null;
      return false;
    }));
}

/** The flight Passport for Wallet, all time or one year. Added again later, it takes the old card's place. */
export async function addPassportToWallet(p: WalletPassport): Promise<WalletResult> {
  let id: string | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const store = require('@react-native-async-storage/async-storage').default as { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };
    id = await store.getItem(PASSPORT_ID);
    if (!id) {
      id = Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
      await store.setItem(PASSPORT_ID, id);
    }
  } catch {
    return 'error';
  }
  return requestAndAdd({ kind: 'passport', id, ...p });
}

/** A flight has what a flight pass needs: a flight number, a date and both airports. */
export function flightCanBePass(leg: Pick<TransportLeg, 'mode' | 'carrier' | 'date' | 'fromCode' | 'toCode'>): boolean {
  return leg.mode === 'flight' && Boolean(leg.carrier && /^[A-Z0-9]{2}\s?\d{1,4}[A-Z]?$/i.test(leg.carrier.trim()) && leg.date && /^\d{4}-\d{2}-\d{2}$/.test(leg.date) && leg.fromCode && leg.toCode);
}

/**
 * A flight's details as a Wallet pass (never a boarding pass): airline logo, flight number, both airports with
 * local times, terminal, gate and seat when known, and the traveller's status with that airline when saved. It comes
 * up on the Lock Screen on the day and at the departure airport.
 */
export async function addFlightToWallet(leg: TransportLeg): Promise<WalletResult> {
  if (!flightCanBePass(leg)) return 'unavailable';
  const flightNumber = leg.carrier!.trim().toUpperCase().replace(/^([A-Z0-9]{2})\s?(\d)/, '$1 $2');
  const code = flightNumber.slice(0, 2);
  const from = airportByCode(leg.fromCode);
  const to = airportByCode(leg.toCode);
  const fromZone = airportTimeZone(leg.fromCode) || undefined;
  const toZone = airportTimeZone(leg.toCode) || undefined;
  // the landing time the app shows (a saved time that's impossible for the route is ignored, Oliver 13 Dec: "10:40"
  // for a 17:50 Reykjavik-London flight); required here: homeTime is a big module the pass code otherwise skips
  const { legTimes } = require('./homeTime') as typeof import('./homeTime');
  const arriveTime = legTimes(leg, deviceTimeZone()).arriveLocal?.split(' ')[0] || leg.arriveTime;
  // arrival the next day when it lands "earlier" than it left (overnight flights)
  let arriveDate = leg.date;
  if (leg.departTime && arriveTime && leg.date && fromZone && toZone) {
    const d = localTimeToDate(leg.date, leg.departTime, fromZone);
    const a = localTimeToDate(leg.date, arriveTime, toZone);
    if (d && a && a.getTime() <= d.getTime()) {
      const next = new Date(Date.parse(`${leg.date}T00:00:00Z`) + 86400000);
      arriveDate = next.toISOString().slice(0, 10);
    }
  }
  const prog = airlineProgrammeForCode(code);
  const status = prog ? (await airlineStatuses())[prog.id] : undefined;
  // the day's live gate, terminal and new departure time when the app already has them (Oliver 13 Dec: the pass said
  // 17:50 with no gate while BA803 was 28 min late from D32)
  let live: import('./flightStatus').LiveFlight | null = null;
  try {
    const fs = require('./flightStatus') as typeof import('./flightStatus');
    live = fs.cachedLiveFlight(leg.carrier, leg.date, fs.legEnds(leg));
  } catch {
    live = null;
  }
  const late = live?.depart.delay && live.depart.delay >= 5 && leg.departTime ? Math.round(live.depart.delay) : 0;
  const shifted = late
    ? (() => {
        const [h, m] = leg.departTime!.split(':').map(Number);
        const t = (h * 60 + m + late) % 1440;
        return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
      })()
    : undefined;
  return requestAndAdd({
    kind: 'flight',
    flightNumber,
    airline: code,
    airlineName: prog?.airlineName,
    date: leg.date,
    departTime: shifted || leg.departTime,
    ...(shifted ? { departWas: leg.departTime } : {}),
    arriveTime,
    arriveDate,
    from: leg.fromCode,
    to: leg.toCode,
    fromName: from?.name,
    toName: to?.name,
    fromZone,
    toZone,
    fromLat: from?.lat,
    fromLng: from?.lng,
    terminal: live?.depart.terminal || leg.terminal,
    gate: live?.depart.gate || leg.gate,
    seat: leg.seat,
    aircraft: leg.aircraft,
    duration: leg.duration,
    bookingRef: leg.bookingRef,
    ...(prog && status?.tier ? { programme: prog.programme, tier: status.tier, number: status.number } : {}),
    logoPng: await airlineLogoPng(code),
    ...destinationPhoto(to?.lat, to?.lng),
  });
}

/** a photo of where the flight lands for the pass's strip (the same Commons pictures as the app's region photos), with
 *  its credit for the back of the pass (Oliver 13 Dec: "add some images ... picture of the location") */
function destinationPhoto(lat?: number | null, lng?: number | null): { photoUrls?: string[]; photoCredit?: string } {
  try {
    const { regionalKeyNear } = require('./regionalPhotos') as typeof import('./regionalPhotos');
    const credits = require('./regionalPhotoCredits.json') as Record<string, { thumb?: string; author?: string; licence?: string; page?: string }>;
    const key = regionalKeyNear(lat, lng);
    const c = key ? credits[key] : undefined;
    if (!c?.thumb) return {};
    return { photoUrls: [c.thumb], photoCredit: [c.author, c.licence, 'Wikimedia Commons'].filter(Boolean).join(', ') };
  } catch {
    return {};
  }
}
