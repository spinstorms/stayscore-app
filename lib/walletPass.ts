/**
 * Apple Wallet "stay passes" (build 1.3.5+). A booked stay in a trip becomes a Wallet pass: hotel photo, its logo,
 * check-in and check-out in hotel time, StayOdds %, where it is, the booking reference on the back. It shows on the
 * Lock Screen on check-in day and near the hotel.
 *
 * The pass is signed by the wallet-pass Supabase Edge Function (supabase/functions/wallet-pass): the signing key
 * stays in the function's secrets and never comes to the phone. The app sends the stay, gets the .pkpass back and
 * hands it to Apple's "Add to Wallet" sheet (modules/stayodds-wallet).
 *
 * iPhone only. Older builds (this JS reaches them over the air) have no StayOddsWallet module, so the button hides.
 * Android: Google Wallet needs a Google Wallet issuer account, which StayOdds doesn't have yet, so nothing shows.
 */
import { Platform } from 'react-native';
import { airportTimeZone, deviceTimeZone, nearestAirport } from './airports';
import { BRAND } from './brand';
import { HOTEL_LOGO_ASSETS } from './hotelLogos';
import { computeStayOdds } from './scoring';
import { baseHotelId } from './tripExport';
import type { Hotel } from './types';
import { widgetLogoKey } from './widgetSync';

type NativeWallet = {
  canAddPasses?: () => Promise<boolean>;
  addPass?: (base64: string) => Promise<string>;
};

export type WalletResult = 'added' | 'cancelled' | 'exists' | 'invalid' | 'busy' | 'unavailable' | 'error' | 'offline';

const ENDPOINT = `${BRAND.supabaseUrl}/functions/v1/wallet-pass`;

let cached: NativeWallet | null | undefined;
function mod(): NativeWallet | null {
  if (cached !== undefined) return cached;
  if (Platform.OS !== 'ios') return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsWallet') as NativeWallet | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

/** This build has the Wallet module (iPhone 1.3.5+). Android and older builds: false. */
export function walletPassesSupported(): boolean {
  const m = mod();
  return Boolean(m?.addPass && m?.canAddPasses);
}

let canAdd: Promise<boolean> | null = null;
/** The phone can add passes right now (Wallet there and not restricted). Asked once per session. */
export function canAddWalletPasses(): Promise<boolean> {
  if (!walletPassesSupported()) return Promise.resolve(false);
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
function logoFor(hotel: WalletStay['hotel']): { logoPath?: string; logoPng?: string } {
  const id = baseHotelId(hotel.id);
  const own = HOTEL_LOGO_ASSETS[id];
  if (own?.hd) return { logoPath: `/assets/hotel-logos-hd/${id}.png` };
  if (own?.uri?.startsWith('data:image/png;base64,')) return { logoPng: own.uri.slice('data:image/png;base64,'.length) };
  const key = widgetLogoKey(hotel.brand, null);
  if (key?.startsWith('logo_')) return { logoPath: `/assets/brand-logos/${key.slice(5).replace(/_/g, '-')}.png` };
  return {};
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
  const photo = typeof h.thumbnail === 'string' && /^https:\/\//i.test(h.thumbnail) && !h.thumbnail.includes('/placeholders/') ? h.thumbnail : undefined;
  return {
    hotelId: baseHotelId(h.id),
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
    bookingRef: stay.bookingRef || undefined,
    photoUrl: photo,
    ...logoFor(h),
  };
}

/**
 * Makes the pass and shows Apple's "Add to Wallet" sheet. "exists" means it was already in Wallet (Wallet opens on
 * it). Never throws.
 */
export async function addStayToWallet(stay: WalletStay): Promise<WalletResult> {
  const m = mod();
  if (!m?.addPass || !stayHasDates(stay.checkIn, stay.checkOut)) return 'unavailable';
  let base64: string | undefined;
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
      body: JSON.stringify(walletPassRequest(stay)),
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return 'error';
    const body = (await res.json()) as { pass?: string };
    base64 = body.pass;
  } catch {
    return 'offline';
  }
  if (!base64) return 'error';
  try {
    const r = await m.addPass(base64);
    return (['added', 'cancelled', 'exists', 'invalid', 'busy', 'unavailable'] as const).includes(r as never) ? (r as WalletResult) : 'error';
  } catch {
    return 'error';
  }
}
