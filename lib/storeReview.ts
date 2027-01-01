/**
 * Store rating: the system's own in-app review sheet (Apple App Store / Google Play), shown only after real use,
 * plus the permanent "Rate StayOdds" link for Settings.
 *
 * Apple 5.6.1 / Google Play rules we follow:
 * - only the system sheet (no "Do you like the app?" pre-question), never on launch or onboarding, never from a button;
 * - asked after a positive milestone: 3 meaningful actions (viewing a hotel's score breakdown counts 1, shortlisting
 *   a hotel counts as a milestone on its own), at least 2 days after install, and at most once per app version and
 *   once every 120 days. The OS may still decide not to show it (Apple: max 3 times a year).
 *
 * The native call goes through our own module (StayOddsWidgetBridge.requestReview): iOS uses StoreKit's
 * AppStore.requestReview(in:) (iOS 16+), Android uses Play In-App Review. Builds without it simply never ask.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nativeVersion } from './nativeVersion';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

/** App Store ID (App Store Connect → App Information → Apple ID). Also in eas.json submit.production.ios.ascAppId. */
export const APP_STORE_ID = '6839838086';
/** Google Play package name (app.json android.package). */
export const ANDROID_PACKAGE = 'com.stayodds.app';

const KEY = 'stayodds_review_state_v2';
const OLD_KEY = 'stayodds_review_prompt_v1';
const DAY = 24 * 3600 * 1000;
const MIN_DAYS_SINCE_INSTALL = 2;
const MIN_DAYS_BETWEEN_PROMPTS = 120;
const ACTIONS_NEEDED = 3;

type ReviewState = {
  installDate: number;
  meaningfulActionCount: number;
  hasPromptedForVersion: string | null;
  lastPromptDate: number;
};

/** Points per kind of action; a shortlisted hotel or a saved trip is a milestone by itself. */
const WEIGHT: Record<string, number> = {
  'score-breakdown': 1,
  shortlist: ACTIONS_NEEDED,
  trip: ACTIONS_NEEDED,
  // 1.3.6: closing the recap of a trip that has ended (a happy moment, never mid-task)
  'trip-recap': ACTIONS_NEEDED,
};

/** The installed app's own version (the one in TestFlight / the store). expoConfig.version comes with each
 *  over-the-air update, so an older install showed the newest number (Oliver 16 Dec: Settings said 1.4.5 on 1.4.3). */
export function appVersion(): string {
  return nativeVersion();
}

async function load(): Promise<ReviewState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as ReviewState;
    // carry over the first version of this prompt (Dec 2026): its first-seen date and last ask
    const old = await AsyncStorage.getItem(OLD_KEY);
    const o = old ? (JSON.parse(old) as { firstSeen?: number; lastAsked?: number }) : {};
    return {
      installDate: o.firstSeen ?? Date.now(),
      meaningfulActionCount: 0,
      hasPromptedForVersion: null,
      lastPromptDate: o.lastAsked ?? 0,
    };
  } catch {
    return { installDate: Date.now(), meaningfulActionCount: 0, hasPromptedForVersion: null, lastPromptDate: 0 };
  }
}

async function save(s: ReviewState): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // storage full or unavailable: skip
  }
}

/** Call once at app start: records the install date (never prompts). */
export async function noteAppOpened(): Promise<void> {
  const s = await load();
  await save(s);
}

/**
 * Call after a positive action. Asks the OS for its review sheet when every rule above is met.
 * `requestReview` is the native call (kept outside so this file has no native imports).
 */
export async function noteMeaningfulAction(reason: string, requestReview?: () => Promise<boolean>): Promise<void> {
  const s = await load();
  s.meaningfulActionCount += WEIGHT[reason] ?? 1;
  const now = Date.now();
  const version = appVersion();
  const ready =
    !!requestReview &&
    s.meaningfulActionCount >= ACTIONS_NEEDED &&
    now - s.installDate >= MIN_DAYS_SINCE_INSTALL * DAY &&
    s.hasPromptedForVersion !== version &&
    now - s.lastPromptDate >= MIN_DAYS_BETWEEN_PROMPTS * DAY;
  await save(s);
  if (ready && requestReview) waiting = requestReview;
}

/** the review sheet that is due, kept until the next page opens */
let waiting: (() => Promise<boolean>) | null = null;
let soon: ReturnType<typeof setTimeout> | undefined;
/** long enough for the new page to have settled; a tap on to another page starts it again */
export const CALM_MS = 1500;

/**
 * Call when a page opens. Saving a hotel or a trip opens a question of its own, and the store's box came up on top of it: a tap meant
 * for "New trip" picked three stars (seen 1 Jan 2027). A page that has just opened has no window over it.
 */
export function reviewOnNewPage(): void {
  clearTimeout(soon);
  if (!waiting) return;
  soon = setTimeout(() => {
    const ask = waiting;
    waiting = null;
    if (!ask) return;
    void (async () => {
      const s = await load();
      await save({ ...s, hasPromptedForVersion: appVersion(), lastPromptDate: Date.now(), meaningfulActionCount: 0 });
      await ask();
    })().catch(() => false);
  }, CALM_MS);
}

/** The store's own "write a review" page, for the Settings row (a button may open this, never the review sheet). */
export async function openStoreReviewPage(): Promise<void> {
  if (Platform.OS === 'android') {
    const market = `market://details?id=${ANDROID_PACKAGE}&showAllReviews=true`;
    const web = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}&showAllReviews=true`;
    try {
      await Linking.openURL(market); // opens the Play Store app straight on the reviews
    } catch {
      await Linking.openURL(web).catch(() => {}); // no Play Store app: the web page
    }
    return;
  }
  await Linking.openURL(`https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`).catch(() => {});
}
