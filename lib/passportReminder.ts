import AsyncStorage from '@react-native-async-storage/async-storage';
import { t } from './i18n';
import { askTripAlertsOnce, cancelTripAlert, scheduleTripAlert } from './localNotifications';
import { niceExpiry, reminderDates } from './passportDates';

/** The day your passport runs out, on this phone only (no number, no name), and reminders 9, 6 and 3 months before. */
const KEY = 'stayodds_passport_expiry_v1';
interface Saved { date: string; ids: string[] }

export async function loadPassportExpiry(): Promise<string | null> {
  try {
    const d = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null') as Saved | null;
    return d?.date ?? null;
  } catch {
    return null;
  }
}
export async function savePassportExpiry(date: string | null): Promise<void> {
  try {
    const old = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null') as Saved | null;
    for (const id of old?.ids ?? []) await cancelTripAlert(id);
  } catch { /* nothing to cancel */ }
  if (!date) {
    await AsyncStorage.removeItem(KEY).catch(() => undefined);
    return;
  }
  await AsyncStorage.setItem(KEY, JSON.stringify({ date, ids: [] })).catch(() => undefined);
  await askTripAlertsOnce();
  const ids: string[] = [];
  for (const { at, months } of reminderDates(date, Date.now())) {
    const id = await scheduleTripAlert(new Date(at), t('Your passport runs out in {n} months', { n: months }), t('It ends on {date}. Many countries want 6 months left on it when you land.', { date: niceExpiry(date) }), 'stayodds://flights?tab=passport');
    if (id) ids.push(id);
  }
  await AsyncStorage.setItem(KEY, JSON.stringify({ date, ids })).catch(() => undefined);
}
