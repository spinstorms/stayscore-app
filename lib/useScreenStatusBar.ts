import { useFocusEffect, useNavigation } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useRef } from 'react';
import { StatusBar } from 'react-native';
import { useSplashVisible } from './splashState';

/**
 * The one place that decides the colour of the clock, Wi-Fi, signal and battery.
 *
 * Every page follows StayOdds' own look by itself: dark on the light pages, white on the dark ones, and it changes with
 * the Appearance setting. A page that is always dark (map, flights, weather) says so with useScreenStatusBar('light').
 *
 * Never hand a page back to 'auto': iOS reads 'auto' from the PHONE's Dark Mode, so with the phone dark and StayOdds
 * light the clock and Wi-Fi went white on cream (Oliver 24 Dec 2026: "it's something which comes up often"). And with
 * native tabs all the tabs share one screen, so a page closing must not undo the page that has just opened: each page
 * holds a claim, and the newest claim still open wins.
 *
 * (iOS asks the root stack's "(tabs)" screen, not expo-status-bar's <StatusBar>, which only reaches full-screen modals;
 * so the style goes on every navigator from the page up.)
 */
type Style = 'light' | 'dark';
type Nav = { getParent?: () => Nav | undefined; setOptions?: (o: object) => void };
type Claim = { navs: Nav[]; style: Style };

const IOS = process.env.EXPO_OS === 'ios';
const ANDROID = process.env.EXPO_OS === 'android';
let look: Style = 'dark';
const claims: Claim[] = [];
/** screens no claim holds any more: they keep following the look */
const free = new Set<Nav>();

const put = (n: Nav, statusBarStyle: Style) => {
  try {
    n.setOptions?.({ statusBarStyle });
  } catch {
    free.delete(n); // closed, or not a native stack screen
  }
};
function apply() {
  free.forEach((n) => put(n, look));
  claims.forEach((c) => c.navs.forEach((n) => put(n, c.style)));
}
function claim(navigation: unknown, style: Style, over = false): () => void {
  // something over a page (which may sit outside the page's navigator, as the directions sheet does) covers that page too
  const navs: Nav[] = over ? [...(claims[claims.length - 1]?.navs ?? [])] : [];
  for (let n = navigation as Nav | undefined; n; n = n.getParent?.()) navs.push(n);
  const mine: Claim = { navs, style };
  claims.push(mine);
  navs.forEach((n) => free.delete(n));
  apply();
  return () => {
    const i = claims.indexOf(mine);
    if (i >= 0) claims.splice(i, 1);
    navs.forEach((n) => free.add(n));
    apply();
  };
}

/**
 * Android has one clock colour for the whole app, set by whoever spoke last, so a page left through the side menu could
 * leave its white clock on the next cream page (weather to Explore, Oliver's Pixel Fold, 28 Dec 2026). Never give an Android
 * screen a `statusBarStyle` option: once one has it, react-native-screens paints the clock white on every page after it. The page on screen
 * says its colour when it opens, and again once the one before has finished closing; leaving, the look comes back.
 */
let droidPage: { style: Style } | null = null;
/** the flight board lies over every page, so its colour wins while it shows */
let board: Style | null = null;
let boardAgain: (() => void) | null = null;
/** sheets and full maps open over the page, newest last: the top one's colour wins, and the page's own comes back after it */
const droidOver: { style: Style }[] = [];
function sayDroid() {
  if (boardAgain) boardAgain();
  else setStatusBarStyle(board ?? droidOver[droidOver.length - 1]?.style ?? droidPage?.style ?? look);
}
/**
 * React Native puts nothing back when a sheet's <StatusBar> goes, if a page further down says the same colour: Compare's
 * dark map kept the hotel list's black clock (31 Dec 2026). So the colour is said again once the sheet has closed.
 */
function overDroid(style: Style): () => void {
  const mine = { style };
  droidOver.push(mine);
  const later = [0, 80, 600].map((ms) => setTimeout(sayDroid, ms));
  return () => {
    later.forEach(clearTimeout);
    droidOver.splice(droidOver.indexOf(mine), 1);
    [0, 80, 400].forEach((ms) => setTimeout(sayDroid, ms));
  };
}
function claimDroid(style: Style): () => void {
  const mine = { style };
  droidPage = mine;
  const say = () => { if (droidPage === mine) sayDroid(); };
  say();
  const later = [80, 600].map((ms) => setTimeout(say, ms));
  return () => {
    later.forEach(clearTimeout);
    if (droidPage !== mine) return;
    droidPage = null;
    sayDroid();
  };
}

/** Root layout: StayOdds' own look. Also give the result to the root stack's screenOptions, for pages with no claim. */
export function useStatusBarLook(isDark: boolean): Style {
  const style: Style = isDark ? 'light' : 'dark';
  useEffect(() => {
    look = style;
    if (IOS) apply();
  }, [style]);
  return style;
}

/** This page's own colour while it is on screen (null: it isn't a page of its own just now). */
export function useScreenStatusBar(style: Style | null) {
  const navigation = useNavigation();
  // light on the navy launch splash, then the screen's own style once it has gone
  const splash = useSplashVisible();
  const eff = style && splash ? 'light' : style;
  useFocusEffect(useCallback(() => (!eff ? undefined : IOS ? claim(navigation, eff) : ANDROID ? claimDroid(eff) : undefined), [navigation, eff]));
  // closed for good: nothing left to colour (runs after the claim above has gone)
  useEffect(() => () => void free.delete(navigation as unknown as Nav), [navigation]);
}

/** A sheet or viewer over the page: its colour while `on`, then the page's again. */
export function useOverlayStatusBar(on: boolean, style: Style) {
  const navigation = useNavigation();
  const nav = useRef(navigation);
  nav.current = navigation;
  useEffect(() => (!on ? undefined : IOS ? claim(nav.current, style, true) : ANDROID ? overDroid(style) : undefined), [on, style]);
}

/** Android's flight board, drawn over whatever page is open: a white clock on its dark map, then the page's own again. */
export function useBoardStatusBar(style: Style) {
  useEffect(() => {
    if (!ANDROID) return undefined;
    board = style;
    // a claim on React Native's own stack: setStatusBarStyle only changes the default, so any page's <StatusBar> under the
    // board took the clock back to black on the dark map (open Android fold, 29 Dec 2026)
    let mine = StatusBar.pushStackEntry({ barStyle: `${style}-content` });
    // on top again: opening Flights with the phone already half folded puts the page's own <StatusBar> up after the board's
    const say = () => {
      StatusBar.popStackEntry(mine);
      mine = StatusBar.pushStackEntry({ barStyle: `${style}-content` });
      setStatusBarStyle(style);
    };
    boardAgain = say;
    say();
    // a page opening under it speaks up several times in its first second or so: hold the colour until it has settled
    const hold = setInterval(say, 100);
    const later = setTimeout(() => clearInterval(hold), 2500);
    return () => {
      clearInterval(hold);
      clearTimeout(later);
      board = null;
      boardAgain = null;
      StatusBar.popStackEntry(mine);
      const back = () => { if (!board) sayDroid(); };
      back();
      setTimeout(back, 80);
    };
  }, [style]);
}
