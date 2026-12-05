import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { computeStayOdds } from './scoring';
import type { Hotel } from './types';

/** "Best odds near you": location, nearby ranking, nearby alerts and the store-rating prompt. */

export type LocationStatus = 'always' | 'whenInUse' | 'denied' | 'restricted' | 'notDetermined' | 'unavailable';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface NearbyHotel {
  hotel: Hotel;
  score: number;
  distanceKm: number;
}

type NearbyBridge = {
  nearbyStatus?: () => Promise<{ status: LocationStatus; alerts: boolean; minScore: number; alertsSupported?: boolean } | null>;
  requestLocationPermission?: () => Promise<LocationStatus>;
  getCurrentLocation?: () => Promise<LatLng | null>;
  setNearbyAlerts?: (enabled: boolean, minScore: number) => Promise<LocationStatus | 'unsupported'>;
  refreshNearbyAlerts?: () => Promise<boolean>;
  requestReview?: () => Promise<boolean>;
};

function bridge(): NearbyBridge | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as NearbyBridge | null;
  } catch {
    return null;
  }
}

const LAST_LOC_KEY = 'stayodds_last_location_v1';

export function nearbySupported(): boolean {
  if (Platform.OS === 'web') return typeof navigator !== 'undefined' && Boolean(navigator.geolocation);
  return Boolean(bridge()?.getCurrentLocation);
}

export async function getLocationStatus(): Promise<LocationStatus> {
  if (Platform.OS === 'web') return 'notDetermined';
  const b = bridge();
  if (!b?.nearbyStatus) return 'unavailable';
  try {
    const s = await b.nearbyStatus();
    return s?.status ?? 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export async function getNearbyAlertState(): Promise<{ enabled: boolean; minScore: number; supported: boolean }> {
  const b = bridge();
  if (!b?.nearbyStatus || !b.setNearbyAlerts) return { enabled: false, minScore: 85, supported: false };
  try {
    const s = await b.nearbyStatus();
    return { enabled: Boolean(s?.alerts), minScore: s?.minScore ?? 85, supported: s?.alertsSupported !== false };
  } catch {
    return { enabled: false, minScore: 85, supported: false };
  }
}

export async function requestLocation(): Promise<LocationStatus> {
  if (Platform.OS === 'web') return 'whenInUse';
  const b = bridge();
  if (!b?.requestLocationPermission) return 'unavailable';
  try {
    return await b.requestLocationPermission();
  } catch {
    return 'unavailable';
  }
}

export async function getCurrentLocation(): Promise<LatLng | null> {
  let loc: LatLng | null = null;
  if (Platform.OS === 'web') {
    loc = await new Promise<LatLng | null>((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => resolve(null),
        { maximumAge: 10 * 60 * 1000, timeout: 12000 }
      );
    });
  } else {
    const b = bridge();
    if (b?.getCurrentLocation) {
      try {
        loc = await b.getCurrentLocation();
      } catch {
        loc = null;
      }
    }
  }
  if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)) {
    void AsyncStorage.setItem(LAST_LOC_KEY, JSON.stringify({ ...loc, at: Date.now() })).catch(() => undefined);
    return loc;
  }
  return null;
}

/** The last position StayOdds saw (used for the Watch and widgets between app opens). */
export async function getLastLocation(): Promise<LatLng | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_LOC_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { lat?: number; lng?: number };
    return typeof v.lat === 'number' && typeof v.lng === 'number' ? { lat: v.lat, lng: v.lng } : null;
  } catch {
    return null;
  }
}

export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Highest-scoring hotels near a point. Hotels within the first radius that has at least `limit` scored hotels,
 * sorted by score; if nothing is within 500 km, the nearest scored hotels anywhere.
 */
export function findNearby(hotels: Hotel[], here: LatLng, limit = 10, minInRange = Math.min(limit, 5)): NearbyHotel[] {
  const all: NearbyHotel[] = [];
  for (const h of hotels) {
    if (typeof h.lat !== 'number' || typeof h.lng !== 'number' || (h.lat === 0 && h.lng === 0)) continue;
    const score = computeStayOdds(h).greatStayOdds;
    if (typeof score !== 'number') continue;
    all.push({ hotel: h, score, distanceKm: distanceKm(here, { lat: h.lat, lng: h.lng }) });
  }
  for (const radius of [25, 60, 150, 300, 500]) {
    const inRange = all.filter((x) => x.distanceKm <= radius);
    if (inRange.length >= minInRange || radius === 500) {
      if (inRange.length > 0) {
        return inRange.sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm).slice(0, limit);
      }
    }
  }
  return all.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit);
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(100, Math.round((km * 1000) / 100) * 100)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export async function setNearbyAlerts(enabled: boolean, minScore = 85): Promise<LocationStatus | 'unsupported'> {
  const b = bridge();
  if (!b?.setNearbyAlerts) return 'unsupported';
  try {
    return await b.setNearbyAlerts(enabled, minScore);
  } catch {
    return 'unsupported';
  }
}

export function refreshNearbyAlerts(): void {
  const b = bridge();
  if (b?.refreshNearbyAlerts) void b.refreshNearbyAlerts().catch(() => false);
}

// ---- store rating prompt ----

const REVIEW_KEY = 'stayodds_review_prompt_v1';

/**
 * Called after a good moment (a saved trip, a decisive compare, a filled plan). Asks for a rating at most once every
 * four months, and only after a few good moments, so it never interrupts someone who has just arrived.
 */
export async function noteGoodMoment(reason: string): Promise<void> {
  const b = bridge();
  if (!b?.requestReview) return;
  try {
    const raw = await AsyncStorage.getItem(REVIEW_KEY);
    const state = raw ? (JSON.parse(raw) as { moments?: number; lastAsked?: number; firstSeen?: number }) : {};
    const now = Date.now();
    const moments = (state.moments ?? 0) + 1;
    const firstSeen = state.firstSeen ?? now;
    const lastAsked = state.lastAsked ?? 0;
    const ready = moments >= 3 && now - firstSeen > 2 * 24 * 3600 * 1000 && now - lastAsked > 120 * 24 * 3600 * 1000;
    await AsyncStorage.setItem(
      REVIEW_KEY,
      JSON.stringify({ moments, firstSeen, lastAsked: ready ? now : lastAsked, lastReason: reason })
    );
    if (ready) {
      setTimeout(() => {
        void b.requestReview?.().catch(() => false);
      }, 1200);
    }
  } catch {
    // never block the user's action
  }
}
