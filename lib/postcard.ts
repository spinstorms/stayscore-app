/**
 * N154 (1.4.4): an illustrated postcard of a hotel, drawn on the iPhone by Apple's Image Playground (free and
 * private, iOS 18.1+ with Apple Intelligence). It draws the place (lib/postcardScene.ts), not the hotel's photo; the person
 * keeps the one they like in Apple's sheet, then our postcard (components/PostcardModal.tsx) puts the names on it. Hidden everywhere else.
 */
import { Platform } from 'react-native';
import { postcardScene } from './postcardScene';
import type { Hotel } from './types';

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

/** opens Apple's sheet; the drawing when the person keeps one */
export async function drawHotelPostcard(h: Hotel): Promise<string | null> {
  const b = bridge();
  if (!b?.makePlaygroundImage) return null;
  const url = await b.makePlaygroundImage([postcardScene(h)], null).catch(() => null);
  // Apple's sheet is still on its way down: a page opened at once never appears
  if (url) await new Promise((r) => setTimeout(r, 700));
  return url;
}
