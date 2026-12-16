/**
 * N154 (1.4.4): an illustrated postcard of a hotel, drawn on the iPhone by Apple's Image Playground (free and
 * private, iOS 18.1+ with Apple Intelligence). The hotel's own photo is the starting picture; the person chooses the
 * style in Apple's sheet, then shares or saves it. Hidden everywhere else.
 */
import { Platform, Share } from 'react-native';
import type { Hotel } from './types';
import { widgetPhotoUrl } from './widgetSync';

type Bridge = { imagePlaygroundAvailable?: () => boolean; makePlaygroundImage?: (concepts: string[], photo: string | null) => Promise<string | null> };

function bridge(): Bridge | null {
  if (Platform.OS !== 'ios') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as Bridge | null;
  } catch {
    return null;
  }
}

export function postcardAvailable(): boolean {
  try {
    return Boolean(bridge()?.imagePlaygroundAvailable?.());
  } catch {
    return false;
  }
}

/** opens Apple's sheet; shares the picture when the person keeps one */
export async function makeHotelPostcard(h: Hotel): Promise<boolean> {
  const b = bridge();
  if (!b?.makePlaygroundImage) return false;
  const place = [h.location, h.country].filter(Boolean).join(', ');
  const concepts = [`${h.name}`, place ? `holiday postcard from ${place}` : 'holiday postcard', 'sunny travel memory'].filter(Boolean);
  const url = await b.makePlaygroundImage(concepts, widgetPhotoUrl(h)).catch(() => null);
  if (!url) return false;
  await Share.share({ url, message: `${h.name}${place ? `, ${place}` : ''}` }).catch(() => undefined);
  return true;
}
