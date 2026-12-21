/**
 * "Look around": see the hotel's street and entrance before you arrive (build 1.3.4+).
 * iPhone: Apple Maps Look Around (StayOddsLookAround native module, iOS 16+), with a street-level preview picture
 * for the hotel page and the full-screen view on tap. Only offered where Apple has imagery.
 * Android: Google Street View in the Google Maps app (a free link, no API key), falling back to the Maps website.
 * Older builds (today's phones get this JS over the air) have no native module on iPhone, so the button stays hidden.
 */
import { Linking, Platform } from 'react-native';

type NativeLookAround = {
  isSupported?: () => boolean;
  hasLookAround?: (lat: number, lng: number) => Promise<boolean>;
  snapshot?: (lat: number, lng: number, width: number, height: number) => Promise<string | null>;
  open?: (lat: number, lng: number, title?: string | null) => Promise<boolean>;
};

let cached: NativeLookAround | null | undefined;

function mod(): NativeLookAround | null {
  if (cached !== undefined) return cached;
  if (Platform.OS !== 'ios') return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsLookAround') as NativeLookAround | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

const validCoord = (lat?: number | null, lng?: number | null): boolean =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);

/** True when this phone can show street-level imagery at all (the answer for one place comes from hasLookAround). */
export function lookAroundSupported(): boolean {
  if (Platform.OS === 'android') return true;
  if (Platform.OS !== 'ios') return false;
  try {
    const m = mod();
    return Boolean(m?.hasLookAround && m?.open && (m.isSupported ? m.isSupported() : true));
  } catch {
    return false;
  }
}

const answers = new Map<string, boolean>();
const keyOf = (lat: number, lng: number) => `${lat.toFixed(5)},${lng.toFixed(5)}`;

/**
 * Is there imagery at this spot? iPhone asks Apple Maps (remembered for the session). Android always says yes:
 * Street View covers most hotels, and Google Maps shows the nearest view when there is none right at the door.
 */
export async function hasLookAround(lat?: number | null, lng?: number | null): Promise<boolean> {
  if (!validCoord(lat, lng) || !lookAroundSupported()) return false;
  if (Platform.OS === 'android') return true;
  const k = keyOf(lat as number, lng as number);
  const known = answers.get(k);
  if (known !== undefined) return known;
  try {
    const yes = Boolean(await mod()?.hasLookAround?.(lat as number, lng as number));
    answers.set(k, yes);
    return yes;
  } catch {
    return false;
  }
}

/** iPhone only: a street-level picture of the hotel (file URL), sized in points. Null on Android or with no imagery. */
export async function lookAroundSnapshot(lat: number, lng: number, width: number, height: number): Promise<string | null> {
  if (Platform.OS !== 'ios' || !validCoord(lat, lng)) return null;
  try {
    return (await mod()?.snapshot?.(lat, lng, Math.round(width), Math.round(height))) ?? null;
  } catch {
    return null;
  }
}

/** Opens Look Around (iPhone) or Street View (Android) at the hotel. Resolves false if nothing could be opened. */
export async function openLookAround(lat: number, lng: number, name?: string): Promise<boolean> {
  if (!validCoord(lat, lng)) return false;
  if (Platform.OS === 'ios') {
    try {
      return Boolean(await mod()?.open?.(lat, lng, name ?? null));
    } catch {
      return false;
    }
  }
  // Google's own Maps URL for Street View: Google Maps finds the nearest view to the hotel. The old
  // google.streetview:cbll link opened Google Maps on the phone's own location when there was no view right at the
  // spot (Oliver 21 Dec, Pixel Fold); a resort's door is often well off the road.
  const urls = [
    `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name ? name : `${lat},${lng}`)}`,
  ];
  for (const u of urls) {
    try {
      await Linking.openURL(u);
      return true;
    } catch {
      // try the next one
    }
  }
  return false;
}
