import { Linking, Platform } from 'react-native';

/**
 * Turn-by-turn directions to a hotel in the phone's own maps app (Apple Maps on iPhone, so it shows in CarPlay;
 * Google Maps on Android, so it shows in Android Auto). Free: just a maps link, no API.
 */
export async function openDirections(lat: number, lng: number, name?: string): Promise<void> {
  const q = encodeURIComponent(name || 'Hotel');
  const urls =
    Platform.OS === 'ios'
      ? [`maps://?daddr=${lat},${lng}&dirflg=d&q=${q}`, `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=d`]
      : Platform.OS === 'android'
        ? [`google.navigation:q=${lat},${lng}&mode=d`, `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`]
        : [`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`];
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
