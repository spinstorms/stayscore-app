/**
 * N154 (1.4.4): an illustrated postcard of a hotel, drawn on the iPhone by Apple's Image Playground (free and
 * private, iOS 18.1+ with Apple Intelligence). The hotel's own photo is the starting picture; the person chooses the
 * style in Apple's sheet, then our postcard (components/PostcardModal.tsx) puts the names on it. Hidden everywhere else.
 */
import { Platform } from 'react-native';
import { isKind } from './hotelKinds';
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

/**
 * What the drawing should look like, and nothing else. Never a name, a place, "postcard" or "memory": Image Playground
 * writes those on the picture, cut off and misspelt ("Holiday TRAVICO CITAWEL" over Colima 71, Oliver 29 Dec 2026:
 * "I think it's terrible"). Only what is true of the place: the photo brings the rest.
 */
export function postcardScene(h: Pick<Hotel, 'id' | 'region'>): string[] {
  const place = isKind(h, 'w') ? 'golden grassland' : isKind(h, 'm') ? 'mountain air' : isKind(h, 'b') ? 'sandy beach' : isKind(h, 's') ? 'sea breeze' : 'green leaves';
  return ['sunny day', 'clear blue sky', place];
}

/** opens Apple's sheet; the drawing when the person keeps one */
export async function drawHotelPostcard(h: Hotel): Promise<string | null> {
  const b = bridge();
  if (!b?.makePlaygroundImage) return null;
  const url = await b.makePlaygroundImage(postcardScene(h), widgetPhotoUrl(h)).catch(() => null);
  // Apple's sheet is still on its way down: a page opened at once never appears
  if (url) await new Promise((r) => setTimeout(r, 700));
  return url;
}
