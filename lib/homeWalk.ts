import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ComponentRef } from 'react';
import type { View } from 'react-native';

/**
 * The short walkthrough on the simple Home (Oliver, 27 Dec 2026: "the guide should appear at the start on the simple page
 * as well ... not a super long walkthrough"). Apple's own TipKit is iPhone only and Android has nothing like it, so this
 * is ours and the same on both: it lights up the real buttons, one at a time.
 */
export type WalkSpot = 'hotels' | 'flights' | 'trips' | 'full' | 'watch' | 'tabs' | 'quick';
export type WalkBox = { x: number; y: number; w: number; h: number };
const SEEN = 'stayodds_home_walk_v1';

const spots = new Map<WalkSpot, ComponentRef<typeof View>>();
export const walkRef = (spot: WalkSpot) => {
  let mine: ComponentRef<typeof View> | null = null;
  return (v: ComponentRef<typeof View> | null) => {
    if (v) spots.set(spot, (mine = v));
    // another page may have put its own there since
    else if (spots.get(spot) === mine) spots.delete(spot);
  };
};
/** where that button is now, or null when it isn't on the page */
export const measureSpot = (spot: WalkSpot) =>
  new Promise<WalkBox | null>((done) => {
    const v = spots.get(spot);
    if (!v) return done(null);
    const late = setTimeout(() => done(null), 400);
    v.measureInWindow((x, y, w, h) => {
      clearTimeout(late);
      done(w > 0 && h > 0 ? { x, y, w, h } : null);
    });
  });

/** a guide is on screen now: nothing else may ask anything on top of it */
let guideUp = false;
export const setGuideUp = (on: boolean) => {
  guideUp = on;
};
/** false when a guide is still up after five minutes: ask another day */
export async function afterGuide(): Promise<boolean> {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  // a guide opens a moment after its page does
  await wait(6000);
  for (let i = 0; guideUp && i < 300; i++) await wait(1000);
  return !guideUp;
}

const openers = new Set<() => void>();
export const onOpenWalk = (f: () => void) => {
  openers.add(f);
  return () => {
    openers.delete(f);
  };
};
/** the Guide's "Quick tour" */
export const openWalk = () => openers.forEach((f) => f());
export const walkSeen = () => AsyncStorage.getItem(SEEN).then(Boolean).catch(() => true);
export const walkDone = () => {
  // the older nine pages don't open by themselves after this one
  AsyncStorage.multiSet([[SEEN, String(Date.now())], ['stayodds_welcome_tour_v2', 'walk'], ['stayodds_whats_new_1_6_v1', 'walk']]).catch(() => undefined);
};

/** The tour of the full pages: once, on the first full page somebody opens, and from Settings or the Guide. */
const FULL_SEEN = 'stayodds_full_walk_v1';
const fullOpeners = new Set<() => void>();
export const onOpenFullWalk = (f: () => void) => {
  fullOpeners.add(f);
  return () => {
    fullOpeners.delete(f);
  };
};
export const openFullWalk = () => fullOpeners.forEach((f) => f());
let fullSeen: Promise<boolean> | null = null;
export const fullWalkSeen = () => (fullSeen ??= AsyncStorage.getItem(FULL_SEEN).then(Boolean).catch(() => true));
export const fullWalkDone = () => {
  fullSeen = Promise.resolve(true);
  AsyncStorage.multiSet([[FULL_SEEN, String(Date.now())], ['stayodds_welcome_tour_v2', 'walk'], ['stayodds_whats_new_1_6_v1', 'walk']]).catch(() => undefined);
};

/** What is where on a flight's page: once, the first time a flight of your own is open there, and from Settings (Oliver, 29 Dec
 * 2026: "a little screen pop up when they first open this to tell them a guide where everything is"). After the full tour, never over it. */
const FLIGHT_SEEN = 'stayodds_flight_walk_v1';
const flightOpeners = new Set<() => void>();
export const onOpenFlightWalk = (f: () => void) => {
  flightOpeners.add(f);
  return () => {
    flightOpeners.delete(f);
  };
};
export const openFlightWalk = () => flightOpeners.forEach((f) => f());
export const flightWalkSeen = async () => !(await fullWalkSeen()) || AsyncStorage.getItem(FLIGHT_SEEN).then(Boolean).catch(() => true);
export const flightWalkDone = () => {
  AsyncStorage.setItem(FLIGHT_SEEN, String(Date.now())).catch(() => undefined);
};
