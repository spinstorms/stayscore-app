/**
 * Wake-up alarms from the bedside clock (build 1.3.4+, free). iOS 26+: a real AlarmKit alarm that rings through
 * silent mode and Focus. Android: handed to the phone's own Clock app (AlarmClock.ACTION_SET_ALARM).
 * On older builds, iPhones before iOS 26, the web or Expo Go isAlarmAvailable() is false and the button hides.
 */
import { Platform } from 'react-native';

type AlarmResult = { ok: boolean; id?: string; reason?: 'denied' | 'failed' | 'noclock' };

type NativeAlarm = {
  isAvailable?: () => boolean;
  authorizationStatus?: () => 'authorized' | 'denied' | 'notDetermined' | 'unavailable';
  setAlarm?: (fireAtMs: number, label: string) => Promise<AlarmResult>;
  cancelAlarm?: (id: string) => boolean;
};

let cached: NativeAlarm | null | undefined;

function mod(): NativeAlarm | null {
  if (cached !== undefined) return cached;
  if (Platform.OS === 'web') return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsAlarm') as NativeAlarm | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

export function isAlarmAvailable(): boolean {
  const m = mod();
  if (!m?.setAlarm) return false;
  try {
    return m.isAvailable ? Boolean(m.isAvailable()) : false;
  } catch {
    return false;
  }
}

/** Minutes the zone is ahead of UTC at `at`. */
function zoneOffsetMin(zone: string, at: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
    return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
  } catch {
    return -at.getTimezoneOffset();
  }
}

/** The next time the clock in `zone` (the phone's own when left out) shows hour:minute, as epoch ms. */
export function nextWallClock(hour: number, minute: number, zone?: string, now = new Date()): number {
  const tz = zone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const off = zoneOffsetMin(tz, now);
  const wallNow = new Date(now.getTime() + off * 60000); // UTC fields = wall clock in tz
  let target = Date.UTC(wallNow.getUTCFullYear(), wallNow.getUTCMonth(), wallNow.getUTCDate(), hour, minute, 0);
  if (target <= wallNow.getTime() + 30_000) target += 86_400_000;
  const guess = target - off * 60000;
  // the clocks may change overnight: correct with the offset at the alarm time itself
  const off2 = zoneOffsetMin(tz, new Date(guess));
  return target - off2 * 60000;
}

/**
 * Sets a one-off alarm for the next hour:minute on the hotel's clock (zone) or the phone's.
 * iOS asks for permission the first time (Apple's own prompt).
 */
export async function setWakeAlarm(hour: number, minute: number, label: string, zone?: string): Promise<AlarmResult> {
  const m = mod();
  if (!m?.setAlarm || !isAlarmAvailable()) return { ok: false, reason: 'failed' };
  try {
    const r = await m.setAlarm(nextWallClock(hour, minute, zone), label);
    return r ?? { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export function cancelWakeAlarm(id: string): boolean {
  try {
    return Boolean(mod()?.cancelAlarm?.(id));
  } catch {
    return false;
  }
}
