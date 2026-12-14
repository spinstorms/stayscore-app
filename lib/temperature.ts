/**
 * Temperatures in the unit the phone uses. iPhone: Settings > General > Language & Region > Temperature
 * (AppleTemperatureUnit). Android 14+: Regional preferences put "mu-fahrenhe" / "mu-celsius" in the locale.
 * Otherwise the countries that use Fahrenheit (US and a few others). Always shown with its unit, e.g. 31°C.
 */
import { NativeModules, Platform, Settings } from 'react-native';
import { deviceRegion } from './deviceCurrency';

const F_REGIONS = new Set(['US', 'BS', 'BZ', 'KY', 'PW', 'LR', 'FM', 'MH', 'PR', 'GU', 'VI', 'AS', 'MP']);
let cached: boolean | null = null;

export function usesFahrenheit(): boolean {
  if (cached != null) return cached;
  let f: boolean | null = null;
  try {
    if (Platform.OS === 'ios') {
      const u = Settings.get('AppleTemperatureUnit');
      if (typeof u === 'string') f = /fahrenheit/i.test(u);
    } else if (Platform.OS === 'android') {
      const id = String(NativeModules.I18nManager?.localeIdentifier ?? '');
      if (/mu[-_]fahrenhe/i.test(id)) f = true;
      else if (/mu[-_]celsius/i.test(id)) f = false;
    }
  } catch {}
  if (f == null) f = F_REGIONS.has(deviceRegion());
  cached = f;
  return f;
}

/** a Celsius value as the phone shows temperatures: "31°C" or "88°F" */
export function showTemp(c: number, withUnit = true): string {
  const f = usesFahrenheit();
  const v = Math.round(f ? (c * 9) / 5 + 32 : c);
  return withUnit ? `${v}°${f ? 'F' : 'C'}` : `${v}°`;
}
