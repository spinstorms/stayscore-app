import { Linking, Platform } from 'react-native';

/**
 * Turn-by-turn directions to a hotel in the phone's own maps app (Apple Maps on iPhone, so it shows in CarPlay;
 * Google Maps on Android, so it shows in Android Auto). Free: just a maps link, no API. In the app this is the
 * "Start in Maps" button on the in-app DirectionsSheet; widgets, Siri and deep links still call it directly.
 * mode (default drive) picks driving, walking or public transport in the maps app.
 */
export async function openDirections(
  lat: number,
  lng: number,
  name?: string,
  mode: 'drive' | 'walk' | 'transit' = 'drive',
  /** start somewhere other than here, e.g. the arrival airport (Oliver 18 Dec: airport → hotel by bus or car) */
  from?: { lat: number; lng: number },
): Promise<void> {
  const q = encodeURIComponent(name || 'Hotel');
  const sa = from ? `&saddr=${from.lat},${from.lng}` : '';
  const go = from ? `&origin=${from.lat},${from.lng}` : '';
  const apple = mode === 'walk' ? 'w' : mode === 'transit' ? 'r' : 'd';
  const google = mode === 'walk' ? 'walking' : mode === 'transit' ? 'transit' : 'driving';
  const web = `https://www.google.com/maps/dir/?api=1${go}&destination=${lat},${lng}&travelmode=${google}`;
  const urls =
    Platform.OS === 'ios'
      ? [`maps://?daddr=${lat},${lng}${sa}&dirflg=${apple}&q=${q}`, `https://maps.apple.com/?daddr=${lat},${lng}${sa}&dirflg=${apple}`]
      : Platform.OS === 'android'
        ? // Google's navigation link has no transit, so transit opens the directions page instead
          mode === 'transit' || from
          ? [web]
          : [`google.navigation:q=${lat},${lng}&mode=${mode === 'walk' ? 'w' : 'd'}`, web]
        : [web];
  for (const u of urls) {
    try {
      await Linking.openURL(u);
      return;
    } catch {
      // try the next one
    }
  }
}

/** The link widgets, Siri and Live Activities use: stayodds://directions?lat=..&lng=..&name=..&id=.. */
export function directionsDeepLink(lat: number, lng: number, name: string, id?: string): string {
  return `stayodds://directions?lat=${lat}&lng=${lng}&name=${encodeURIComponent(name)}${id ? `&id=${encodeURIComponent(id)}` : ''}`;
}

/** Airport (or station) to the hotel: a choice of public transport, taxi or car, and walking when it's close. */
export function chooseTransfer(
  from: { lat: number; lng: number; label: string },
  to: { lat: number; lng: number; name: string },
  t: (s: string, v?: Record<string, string | number>) => string,
  alert: (title: string, msg: string, buttons: { text: string; style?: 'cancel'; onPress?: () => void }[]) => void,
): void {
  const r = Math.PI / 180;
  const h = Math.sin(((to.lat - from.lat) * r) / 2) ** 2 + Math.cos(from.lat * r) * Math.cos(to.lat * r) * Math.sin(((to.lng - from.lng) * r) / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(h));
  const dist = km < 10 ? km.toFixed(1) : String(Math.round(km));
  const go = (m: 'walk' | 'drive' | 'transit') => void openDirections(to.lat, to.lng, to.name, m, from);
  alert(
    t('{from} to {to}', { from: from.label, to: to.name }),
    t('{km} km. Pick how you want to get there; your maps app shows the times.', { km: dist }),
    [
      { text: t('Public transport'), onPress: () => go('transit') },
      { text: t('Drive or taxi'), onPress: () => go('drive') },
      ...(km <= 3 ? [{ text: t('Walk'), onPress: () => go('walk') }] : []),
      { text: t('Cancel'), style: 'cancel' as const },
    ],
  );
}
