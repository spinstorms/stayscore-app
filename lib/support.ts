/**
 * "Support StayOdds": a tip through the App Store or Google Play (Oliver, 31 Dec 2026: "an in-app give me some money button").
 * Both stores only allow this through their own payments. A tip unlocks nothing, and nothing in the app asks for one.
 * The button shows only once the store itself lists the tips, so it stays hidden until the products are approved.
 * Android needs the build with N336: older ones only ask Google for subscriptions, find none, and stay hidden.
 */
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

export type Tip = { id: string; price: string };
export type TipResult = 'bought' | 'cancelled' | 'pending' | 'failed';
type Native = { products(ids: string[]): Promise<Tip[]>; buy(id: string): Promise<TipResult> };

/** smallest first; the same ids in App Store Connect and Play Console (Google allows only small letters, numbers, _ and .) */
export const TIP_IDS = ['com.stayodds.app.tip.small', 'com.stayodds.app.tip.medium', 'com.stayodds.app.tip.large'];

const native = Platform.OS === 'web' ? null : requireOptionalNativeModule<Native>('StayOddsPurchases');
let kept: Tip[] = [];

async function load(): Promise<Tip[]> {
  if (kept.length || !native) return kept;
  const list = await native.products(TIP_IDS).catch(() => []);
  kept = TIP_IDS.flatMap((id) => list.filter((x) => x.id === id && !!x.price));
  return kept;
}

/** the tips the store will take from this person, in their own money; none = show no button */
export function useTips(): Tip[] {
  const [tips, setTips] = useState(kept);
  useEffect(() => {
    let live = true;
    void load().then((x) => { if (live) setTips(x); });
    return () => { live = false; };
  }, []);
  return tips;
}

export const giveTip = (id: string): Promise<TipResult> => native?.buy(id).catch(() => 'failed' as const) ?? Promise.resolve('failed');
