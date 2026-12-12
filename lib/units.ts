/**
 * Miles or kilometres, from the phone's own settings, for every road distance (Directions, Road trip). Directions
 * decided by Intl ("en-GB"/"en-US" -> miles) while Road trip always said km, so one drive read 403 mi on one screen
 * and 648 km on the next (QA 12 Dec 2026). Hermes' Intl also says en-US on phones whose language the app has no
 * British localisation for, so the phone's region comes from the native settings first (lib/deviceCurrency).
 *
 * Roads in miles: the UK, the US, Liberia and Myanmar. An iPhone set to the metric system (Settings > General >
 * Language & Region > Measurement System) in the US, or a "measure/ms=metric" locale, gets km; a phone elsewhere
 * set to the US system gets miles.
 */
import { NativeModules, Platform, Settings } from 'react-native';
import { deviceRegion } from './deviceCurrency';

const MILE_REGIONS = new Set(['GB', 'US', 'LR', 'MM']);
let cached: boolean | null = null;

function iosSetting(key: string): unknown {
  try {
    const v = Settings.get(key);
    if (v !== undefined && v !== null) return v;
  } catch {}
  return NativeModules.SettingsManager?.settings?.[key];
}

/** true when the phone counts road distances in miles */
export function usesMiles(): boolean {
  if (cached != null) return cached;
  let miles = false;
  try {
    const region = deviceRegion();
    const loc = Platform.OS === 'ios' ? String(iosSetting('AppleLocale') || '') : String(NativeModules.I18nManager?.localeIdentifier || '');
    const explicit = /(?:measure|ms)=(metric|ussystem|uksystem)/i.exec(loc)?.[1]?.toLowerCase();
    const metricFlag = Platform.OS === 'ios' ? iosSetting('AppleMetricUnits') : undefined;
    if (explicit) miles = explicit !== 'metric';
    else if (region === 'GB') miles = true; // the UK system: metric for most things, miles on the road
    else if (MILE_REGIONS.has(region)) miles = !(metricFlag === true || metricFlag === 1 || metricFlag === '1');
    else miles = metricFlag === false || metricFlag === 0 || metricFlag === '0';
  } catch {
    miles = false;
  }
  cached = miles;
  return miles;
}

/** a road distance in the phone's unit: "648 km" or "403 mi" (one decimal under 10) */
export function fmtRoadKm(km: number): string {
  if (usesMiles()) {
    const mi = km / 1.609344;
    return `${mi < 10 ? mi.toFixed(1) : Math.round(mi).toLocaleString('en-GB')} mi`;
  }
  return `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en-GB')} km`;
}

/**
 * A short walk or ride ("0.3 mi", "450 m") in the phone's unit, for places around a hotel. Miles never drop to
 * yards (QA 12 Dec, final: "281 yd" in one row, "0.2 mi" in the next and km on other screens).
 */
export function fmtNearKm(km: number): string {
  if (usesMiles()) {
    const mi = km / 1.609344;
    return `${mi < 10 ? Math.max(0.1, mi).toFixed(1) : Math.round(mi).toLocaleString('en-GB')} mi`;
  }
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en-GB')} km`;
}
