import { Platform } from 'react-native';
import { HOTEL_PHOTO_IDS } from './hotelPhotoIds';
import { atLeastVersion } from './nativeVersion';

/**
 * A hotel's own photo from inside the store app (1.7.9+, plugins/withHotelPhotos.js): 1,000 of the best rated hotels on
 * top of the ones packed with the code. Shown at once and kept with no internet; the sharper web photo loads over it.
 */
let ids: Set<string> | null = null;
let base: string | null | undefined;
export function builtInHotelPhoto(id?: string | null): { uri: string } | undefined {
  if (!id || Platform.OS === 'web' || !atLeastVersion(1, 7, 9)) return undefined;
  ids ??= new Set(HOTEL_PHOTO_IDS.split(' '));
  if (!ids.has(id)) return undefined;
  if (base === undefined) {
    if (Platform.OS === 'android') base = 'file:///android_asset/hotel-photos/';
    else {
      try {
        const { Paths } = require('expo-file-system') as typeof import('expo-file-system');
        base = `${Paths.bundle.uri.replace(/\/?$/, '/')}HotelPhotos/`;
      } catch {
        base = null;
      }
    }
  }
  return base ? { uri: `${base}${id}.webp` } : undefined;
}
