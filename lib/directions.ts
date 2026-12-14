import { Linking, Platform } from 'react-native';

/**
 * Turn-by-turn directions to a hotel in the phone's own maps app (Apple Maps on iPhone, so it shows in CarPlay;
 * Google Maps on Android, so it shows in Android Auto). Free: just a maps link, no API. In the app this is the
 * "Start in Maps" button on the in-app DirectionsSheet; widgets, Siri and deep links still call it directly.
 * mode (default drive) picks driving, walking or public transport in the maps app.
 */
export async function openDirections(lat: number, lng: number, name?: string, mode: 'drive' | 'walk' | 'transit' = 'drive'): Promise<void> {
  const q = encodeURIComponent(name || 'Hotel');
  const apple = mode === 'walk' ? 'w' : mode === 'transit' ? 'r' : 'd';
  const google = mode === 'walk' ? 'walking' : mode === 'transit' ? 'transit' : 'driving';
  const web = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=${google}`;
  const urls =
    Platform.OS === 'ios'
      ? [`maps://?daddr=${lat},${lng}&dirflg=${apple}&q=${q}`, `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=${apple}`]
      : Platform.OS === 'android'
        ? // Google's navigation link has no transit, so transit opens the directions page instead
          mode === 'transit'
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
