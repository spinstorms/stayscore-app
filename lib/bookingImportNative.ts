import { shareToQuery } from './pendingShare';
/**
 * Phone features for booking import, from the StayOddsBookingImport native module (build 1.2.0+).
 * Every call is optional: on an older build, the web or Expo Go the functions report "not available" and the
 * import sheet simply hides those buttons (pasting text still works everywhere).
 */
import { AppState, Platform } from 'react-native';
import { visitFullPage } from './simpleHome';
import type { CalendarEventLite } from './bookingImport';

export interface SharedPayload {
  /** plain text shared from Mail, Gmail, Messages, a website... */
  text?: string;
  /** text read from a shared PDF or image on the phone */
  extractedText?: string;
  /** short description for the preview, e.g. "Booking.pdf" */
  label?: string;
}

let pendingPayload: SharedPayload | null = null;
const payloadListeners = new Set<(p: SharedPayload) => void>();

function deliver(p: SharedPayload | null): boolean {
  if (!p || !(p.text || p.extractedText)) return false;
  pendingPayload = p;
  // the import sheet is on the trip's own page; on Quick view a shared booking opened Trips and nothing else (31 Dec 2026)
  visitFullPage('trips');
  for (const l of payloadListeners) l(p);
  return true;
}

/** Called by app/+native-intent.tsx when a booking file is opened with StayOdds (iOS "Open in" / Files). */
export function setPendingSharedFile(uri: string): void {
  void readPendingFile(uri).then((p) => deliver(p));
}

type NativeImport = {
  readTextFromFile?: (uri: string) => Promise<string | null>;
  isAvailable?: () => boolean;
  pickImageAndReadText?: () => Promise<string | null>;
  readUpcomingCalendarEvents?: (daysAhead: number) => Promise<CalendarEventLite[] | null>;
  getSharedPayload?: () => Promise<SharedPayload | null>;
  clearSharedPayload?: () => Promise<void>;
  addListener?: (event: string, cb: (p: SharedPayload) => void) => { remove: () => void };
  // build 1.3.4+: read a printed confirmation with the camera
  canScanConfirmation?: () => Promise<boolean>;
  scanConfirmationText?: () => Promise<{ status?: string; text?: string } | null>;
  // build 1.7.0+: boarding passes
  canScanBoardingPass?: () => Promise<boolean>;
  scanBoardingPass?: (hint: string) => Promise<{ status?: string; text?: string } | null>;
  pickImageAndReadBarcodes?: () => Promise<string[] | null>;
  readPhotoPlaces?: () => Promise<{ status?: string; points?: number[]; looked?: number } | null>;
  // the build after 1.7.8, Android: the file chooser, when Google Photos did not hand over the places
  readPhotoPlacesFromFiles?: () => Promise<{ status?: string; points?: number[]; looked?: number } | null>;
};

let cached: NativeImport | null | undefined;

function mod(): NativeImport | null {
  if (cached !== undefined) return cached;
  if (Platform.OS === 'web') return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsBookingImport') as NativeImport | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

export const canReadScreenshots = () => Boolean(mod()?.pickImageAndReadText);
export const canReadCalendar = () => Boolean(mod()?.readUpcomingCalendarEvents);
export const canReceiveShares = () => Boolean(mod()?.getSharedPayload);

/**
 * Build 1.3.4+: can this phone scan a printed booking confirmation with the camera? (iPhone: VisionKit live text,
 * iOS 16+; Android: Google's document scanner.) False on older builds, the web and Expo Go, so the option hides.
 */
export async function canScanConfirmation(): Promise<boolean> {
  const m = mod();
  if (!m?.scanConfirmationText || !m.canScanConfirmation) return false;
  try {
    return Boolean(await m.canScanConfirmation());
  } catch {
    return false;
  }
}

export type ScanResult = { status: 'ok'; text: string } | { status: 'cancelled' | 'denied' | 'unavailable' };

/** Opens the camera scanner and returns the text read from the page, all on the phone. */
export async function scanConfirmation(): Promise<ScanResult> {
  try {
    const r = await mod()?.scanConfirmationText?.();
    if (r?.status === 'ok' && typeof r.text === 'string' && r.text.trim()) return { status: 'ok', text: r.text };
    if (r?.status === 'denied' || r?.status === 'unavailable') return { status: r.status };
    return { status: r ? 'cancelled' : 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}

/** Build 1.7.0+: this phone can read a boarding pass, with the camera or from a screenshot */
export const canReadBoardingPass = () => Boolean(mod()?.scanBoardingPass);
export async function canScanBoardingPass(): Promise<boolean> {
  try {
    return Boolean(await mod()?.canScanBoardingPass?.());
  } catch {
    return false;
  }
}
/** the camera reads the barcode on a boarding pass; only its text comes back */
export async function scanBoardingPass(hint: string): Promise<ScanResult> {
  try {
    const r = await mod()?.scanBoardingPass?.(hint);
    if (r?.status === 'ok' && r.text) return { status: 'ok', text: r.text };
    if (r?.status === 'denied' || r?.status === 'unavailable') return { status: r.status };
    return { status: r ? 'cancelled' : 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}
/** the codes in a screenshot, longest first; null when nothing was picked */
export async function pickBoardingPassCodes(): Promise<string[] | null> {
  try {
    return (await mod()?.pickImageAndReadBarcodes?.()) ?? null;
  } catch {
    return null;
  }
}

/** Build 1.7.0+: when and where your photos were taken (never the photos): the whole library on iPhone if you allow it,
 * the ones you pick on Android */
export const canReadPhotoPlaces = () => Boolean(mod()?.readPhotoPlaces);
/** this build opens Android's photo picker, with Google Photos in it, and can still open the file chooser */
export const canReadPlacesFromFiles = () => Boolean(mod()?.readPhotoPlacesFromFiles);
export async function readPhotoPlaces(fromFiles = false): Promise<{ status: string; points: [number, number, number][]; looked: number }> {
  try {
    const r = fromFiles ? await mod()?.readPhotoPlacesFromFiles?.() : await mod()?.readPhotoPlaces?.();
    const flat = r?.points ?? [];
    const points: [number, number, number][] = [];
    for (let i = 0; i + 2 < flat.length; i += 3) points.push([flat[i], flat[i + 1], flat[i + 2]]);
    return { status: r?.status ?? 'unavailable', points, looked: r?.looked ?? 0 };
  } catch {
    return { status: 'unavailable', points: [], looked: 0 };
  }
}

export async function pickScreenshotText(): Promise<string | null> {
  try {
    return (await mod()?.pickImageAndReadText?.()) ?? null;
  } catch {
    return null;
  }
}

export async function readCalendar(daysAhead = 400): Promise<CalendarEventLite[] | null> {
  try {
    const r = await mod()?.readUpcomingCalendarEvents?.(daysAhead);
    return Array.isArray(r) ? r : r === null ? null : [];
  } catch {
    return null;
  }
}

async function readPendingFile(uri: string): Promise<SharedPayload | null> {
  try {
    const text = await mod()?.readTextFromFile?.(uri);
    const label = decodeURIComponent(uri.split('/').pop() || 'Booking');
    return text ? { extractedText: text, label } : null;
  } catch {
    return null;
  }
}

/** The booking waiting to be imported (shared from another app), once. */
export async function takeSharedPayload(): Promise<SharedPayload | null> {
  const p = pendingPayload;
  pendingPayload = null;
  return p;
}

let watching = false;

/**
 * Watches for bookings shared to StayOdds (Android share sheet). Started once from the root layout; calls
 * onIncoming so the app can open the Trip Planner, where the import sheet picks the booking up.
 */
export function startShareWatcher(onIncoming: () => void, onSearch?: (query: string) => void): () => void {
  if (watching) return () => {};
  watching = true;
  const m = mod();
  let sub: { remove: () => void } | undefined;
  // a shared hotel page or map pin (short text, no booking words) becomes a hotel search instead of an import
  const route = (p: SharedPayload): boolean => {
    const t = p.text || '';
    if (onSearch && t && !p.extractedText && t.length < 400 && !/(confirm|booking|reservation|check-?in|arrival|itinerary|\bnights?\b)/i.test(t)) {
      const q = shareToQuery(t);
      if (q) {
        onSearch(q);
        return false;
      }
    }
    return deliver(p);
  };
  const look = async () => {
    try {
      const p = await m?.getSharedPayload?.();
      if (p) {
        await m?.clearSharedPayload?.();
        if (route(p)) onIncoming();
      }
    } catch {
      // ignore
    }
  };
  void look();
  // iPhone: a screenshot shared while StayOdds was open behind (1.8.15); Android tells the app itself
  const back = Platform.OS === 'ios' ? AppState.addEventListener('change', (st) => { if (st === 'active') void look(); }) : null;
  try {
    sub = m?.addListener?.('onShare', (p: SharedPayload) => {
      void m?.clearSharedPayload?.();
      if (route(p)) onIncoming();
    });
  } catch {
    sub = undefined;
  }
  return () => {
    watching = false;
    sub?.remove();
    back?.remove();
  };
}

/** New bookings shared while the Trip Planner is open. */
export function onShareReceived(cb: (p: SharedPayload) => void): () => void {
  const l = (p: SharedPayload) => {
    pendingPayload = null;
    cb(p);
  };
  payloadListeners.add(l);
  return () => {
    payloadListeners.delete(l);
  };
}
