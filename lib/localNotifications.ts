/**
 * Local notifications with expo-notifications (builds from 1.3.6). No push server: StayOdds' reminders (check-in,
 * flight check-in, time to leave for the airport, landing, price drops) are still scheduled by our own native module
 * (lib/widgetSync.ts scheduleCheckinReminders, lib/priceWatch.ts); this file adds what that module can't do:
 *
 * 1. Routing. On iPhone expo-notifications becomes the notification centre's delegate at launch, before our module,
 *    so taps and in-app banners now come through here: banners show while the app is open, and a tap opens the
 *    notification's stayodds:// link (the native module puts it in userInfo.url, which arrives as data.url).
 * 2. Asking properly, once. The native module only asks for quiet ("provisional") permission, so reminders land
 *    silently in Notification Centre. The first time someone gives a trip real dates, we ask once for banners and
 *    sounds, so the check-in morning and leave-for-the-airport reminders actually reach them. Never at launch.
 * 3. scheduleTripAlert(), for later over-the-air features.
 *
 * Builds before 1.3.6 don't have the module: everything here quietly does nothing there.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import { optionalPackage } from './nativeOptional';

type NotifPkg = typeof import('expo-notifications');

function notif(): NotifPkg | null {
  if (Platform.OS === 'web') return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<NotifPkg>(['ExpoNotificationScheduler', 'ExpoNotificationPermissionsModule', 'ExpoNotificationsHandlerModule', 'ExpoNotificationsEmitter'], () => require('expo-notifications'));
}

export function localNotificationsAvailable(): boolean {
  return notif() != null;
}

const HANDLED_KEY = 'stayodds_notif_handled_v1';
const ASKED_KEY = 'stayodds_notif_asked_v1';

let installed = false;

function linkOf(data: unknown): string | null {
  const url = data && typeof data === 'object' ? (data as Record<string, unknown>).url : null;
  return typeof url === 'string' && /^stayodds:\/\//i.test(url) ? url : null;
}

async function openOnce(id: string, url: string): Promise<void> {
  try {
    // a reload (over-the-air update) hands back the same last tap: open it only once
    if ((await AsyncStorage.getItem(HANDLED_KEY)) === id) return;
    await AsyncStorage.setItem(HANDLED_KEY, id);
  } catch {}
  setTimeout(() => {
    Linking.openURL(url).catch(() => undefined);
  }, 600);
}

/** Call once at app start (app/_layout.tsx). Shows banners while the app is open and opens tapped links. */
export function installNotificationRouting(): void {
  if (installed) return;
  installed = true;
  const N = notif();
  if (!N) return;
  try {
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    N.addNotificationResponseReceivedListener((r) => {
      const url = linkOf(r.notification.request.content.data);
      if (url) void openOnce(r.notification.request.identifier, url);
    });
    // the tap that opened the app from closed
    const last = N.getLastNotificationResponse();
    const url = last ? linkOf(last.notification.request.content.data) : null;
    if (last && url) void openOnce(last.notification.request.identifier, url);
  } catch {
    // routing is best effort; the app works without it
  }
}

/**
 * The first time a trip gets real dates: ask once for full notifications (banners and sounds), if they haven't been
 * decided yet or are only "quiet". Returns true when the system question was shown.
 */
export async function askTripAlertsOnce(): Promise<boolean> {
  const N = notif();
  if (!N) return false;
  try {
    if (await AsyncStorage.getItem(ASKED_KEY)) return false;
    const p = await N.getPermissionsAsync();
    const quiet = Platform.OS === 'ios' && p.ios?.status === N.IosAuthorizationStatus.PROVISIONAL;
    const undecided = p.status === 'undetermined' || (!p.granted && p.canAskAgain && Platform.OS === 'android');
    await AsyncStorage.setItem(ASKED_KEY, String(Date.now()));
    if (!quiet && !undecided) return false;
    await N.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
    return true;
  } catch {
    return false;
  }
}

/** Would askTripAlertsOnce() still ask? (to show a one-line heads-up first) */
export async function willAskTripAlerts(): Promise<boolean> {
  if (!notif()) return false;
  try {
    return !(await AsyncStorage.getItem(ASKED_KEY));
  } catch {
    return false;
  }
}

/** A one-off local notification at `at` that opens `url` when tapped. Returns its id, or null. */
export async function scheduleTripAlert(at: Date, title: string, body: string, url = 'stayodds://trips'): Promise<string | null> {
  const N = notif();
  if (!N || at.getTime() <= Date.now()) return null;
  try {
    return await N.scheduleNotificationAsync({
      content: { title, body, data: { url }, sound: 'default' },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: at },
    });
  } catch {
    return null;
  }
}

export async function cancelTripAlert(id: string): Promise<void> {
  try {
    await notif()?.cancelScheduledNotificationAsync(id);
  } catch {}
}
