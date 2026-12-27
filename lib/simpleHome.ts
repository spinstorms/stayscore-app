import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * The simple Home (Oliver, 26 Dec 2026: "the app is too complicated", from two people): three big choices first, and
 * today's Home one tap behind them. On for everybody until they ask for the full one.
 * - 'simple': the simple Home
 * - 'visit': the full Home for now (tapped Hotels); the simple one is back at the next start
 * - 'full': the full Home every time ("Get the full experience", or Settings)
 */
export type HomeView = 'simple' | 'visit' | 'full';

/**
 * Every page has a simple and a full version, each with its own switch (Oliver, 27 Dec 2026: "I think a switch for each
 * one ... We could make that in the settings, of course. So you could turn it on and off by page"). The button on a page
 * changes that page only; Settings has them all, with one switch over them.
 */
export const SIMPLE_PAGES = ['home', 'trips', 'explore', 'map', 'compare', 'insights', 'flights', 'watch', 'deals', 'holidays', 'brands', 'roadtrip', 'features', 'settings'] as const;
/** the pages that got a simple version first: somebody who has made every one of them full wants the later ones full too */
const FIRST_PAGES = ['trips', 'explore', 'compare', 'insights'] as const;
export type SimplePageKey = (typeof SIMPLE_PAGES)[number];

const KEY = 'stayodds_simple_home_v1'; // Home's own, from before the other pages had one
const PAGES_KEY = 'stayodds_simple_pages_v1'; // the other pages somebody has made full
// null until the phone's own choice is read, so nobody sees the wrong page for a moment
let views: Record<SimplePageKey, HomeView> | null = null;
const early: Partial<Record<SimplePageKey, HomeView>> = {};
const listeners = new Set<() => void>();
const put = (next: Partial<Record<SimplePageKey, HomeView>>) => {
  if (!views) {
    Object.assign(early, next);
    return;
  }
  if (!SIMPLE_PAGES.some((k) => next[k] && next[k] !== views?.[k])) return;
  views = { ...views, ...next };
  listeners.forEach((l) => l());
};

Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(PAGES_KEY)])
  .catch(() => [null, null] as (string | null)[])
  .then(([home, pages]) => {
    const saved = (pages ?? '').split(',');
    const all = home === 'off' && FIRST_PAGES.every((k) => saved.includes(k)) && !saved.includes('v2');
    const full = all ? [...SIMPLE_PAGES.filter((k) => k !== 'settings'), ...saved] : saved;
    const v = {} as Record<SimplePageKey, HomeView>;
    for (const k of SIMPLE_PAGES) v[k] = early[k] ?? ((k === 'home' ? home === 'off' : full.includes(k)) ? 'full' : 'simple');
    views = v;
    listeners.forEach((l) => l());
  });

/** simple or full, remembered */
export function setSimplePages(pages: readonly SimplePageKey[], on: boolean) {
  if (!on) knowsMore();
  put(Object.fromEntries(pages.map((k) => [k, on ? 'simple' : 'full'])));
  if (pages.includes('home')) AsyncStorage.setItem(KEY, on ? 'on' : 'off').catch(() => undefined);
  const now: Partial<Record<SimplePageKey, HomeView>> = views ?? early;
  AsyncStorage.setItem(PAGES_KEY, [...SIMPLE_PAGES.filter((k) => k !== 'home' && now[k] === 'full'), 'v2'].join(',')).catch(() => undefined);
}

/** the full page for now; the simple one is back at the next start */
export const visitFullPage = (page: SimplePageKey) => {
  knowsMore();
  if (views?.[page] !== 'full') put({ [page]: 'visit' });
};
export const backToSimplePage = (page: SimplePageKey) => {
  stepped.delete(page);
  put({ [page]: 'simple' });
};
/** a photo on the simple page opened the full one: Android's Back returns to the photo, not out of the page */
const stepped = new Set<SimplePageKey>();
export const stepIn = (page: SimplePageKey) => {
  stepped.add(page);
  visitFullPage(page);
};
export const hasStepped = (page: SimplePageKey) => stepped.has(page);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export function useSimpleViews(): Record<SimplePageKey, HomeView> | null {
  return useSyncExternalStore(subscribe, () => views, () => views);
}
export function usePageView(page: SimplePageKey): HomeView | null {
  return useSyncExternalStore(subscribe, () => views?.[page] ?? null, () => views?.[page] ?? null);
}

// Home's own names for the same things
export const setSimpleHome = (on: boolean) => setSimplePages(['home'], on);
export const visitFullHome = () => put({ home: 'visit' });
export const backToSimpleHome = () => backToSimplePage('home');
export const useHomeView = () => usePageView('home');

/**
 * "There is a lot more in here": a small bubble by the button on a simple page, at the 3rd, 8th and 20th opening of the
 * app, once each, and never again after anybody has opened a full page (Oliver, 27 Dec 2026: "a reminder that pops up now
 * and again, just saying there's a lot more detail under here, and maps and everything").
 */
const MORE_KEY = 'stayodds_more_inside_v1';
const MORE_AT = [3, 8, 20];
let more = false;
let counted = false;
const setMore = (v: boolean) => {
  if (more === v) return;
  more = v;
  listeners.forEach((l) => l());
};
function knowsMore() {
  counted = true;
  setMore(false);
  AsyncStorage.setItem(MORE_KEY, 'done').catch(() => undefined);
}
/** a simple page is on screen: counts one opening of the app */
export function countSimpleOpen() {
  if (counted) return;
  counted = true;
  AsyncStorage.getItem(MORE_KEY)
    .then((v) => {
      if (v === 'done') return;
      const n = (Number(v) || 0) + 1;
      void AsyncStorage.setItem(MORE_KEY, String(n));
      if (MORE_AT.includes(n)) setMore(true);
    })
    .catch(() => undefined);
}
export const hideMore = () => setMore(false);
export const useMoreInside = () => useSyncExternalStore(subscribe, () => more, () => more);
