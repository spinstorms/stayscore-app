import { Platform } from 'react-native';
import { computeStayOdds, getVerifiedAwards } from './scoring';
import type { TripCollection } from './store';
import type { Hotel, VideoItem } from './types';

export const APP_GROUP_ID = 'group.com.stayodds.app';
export const WIDGET_SNAPSHOT_KEY = 'stayodds_widget_snapshot_v1';

export interface WidgetTripStop {
  id: string;
  name: string;
  location: string;
  country: string;
  stayOdds: number | null;
  nights: number;
}

export interface WidgetTripSnapshot {
  id: string;
  name: string;
  targetMonth?: number;
  daysUntil: number | null;
  isUrgent: boolean; // true when <= 7 days (TimelineEntryRelevance = 100)
  stopCount: number;
  stops: WidgetTripStop[];
  deepLink: string;
}

export interface WidgetHotelSnapshot {
  id: string;
  name: string;
  location: string;
  country: string;
  stayOdds: number | null;
  guestScore: number | null;
  criticScore: number | null;
  gapDelta: number | null;
  gapLabel: string | null;
  awardLabel: string | null;
  deepLink: string;
}

export interface WidgetFilmSnapshot {
  id: string;
  title: string;
  hotelId?: string;
  hotelName?: string;
  stayOdds: number | null;
  publishedLabel?: string;
  deepLink: string;
}

export interface StayOddsWidgetSnapshot {
  updatedAt: number;
  upcomingTrip: WidgetTripSnapshot | null;
  shortlist: WidgetHotelSnapshot[];
  latestFilm: WidgetFilmSnapshot | null;
}

export interface LiveActivityPayload {
  tripName: string;
  title: string;
  subtitle: string;
  flightCode?: string;
  mode: 'flight' | 'checkin';
  deepLink: string;
  stayOdds?: number | null;
  hasStarlink?: boolean;
  statusLabel?: string;
  targetTimestampMs: number;
}

export interface MaterialYouPalette {
  accent: string;
  accentSoft: string;
  surfaceLight: string;
  surfaceDark: string;
  accentDark: string;
}

type NativeBridge = {
  syncSnapshot?: (json: string, appGroup: string) => Promise<void> | void;
  startLiveActivity?: (payload: Record<string, unknown>) => Promise<boolean>;
  endLiveActivity?: () => Promise<boolean>;
  indexSpotlight?: (hotelsJson: string) => Promise<number>;
  getMaterialYouPalette?: () => Promise<MaterialYouPalette | null>;
  startLiveFlightNotification?: (payload: Record<string, unknown>) => Promise<boolean>;
  endLiveFlightNotification?: () => Promise<boolean>;
};

function getNativeBridge(): NativeBridge | null {
  try {
    // Lazy-require so Expo Go & older OTA binaries without the v1.1 native module never crash.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as NativeBridge | null;
  } catch {
    return null;
  }
}

function estimateDaysUntilMonth(targetMonth?: number): number | null {
  if (!targetMonth || targetMonth < 1 || targetMonth > 12) return null;
  const now = new Date();
  let year = now.getFullYear();
  // Target the 1st of the target month; if already passed, roll to next year
  let target = new Date(year, targetMonth - 1, 1);
  if (target.getTime() < now.getTime() - 24 * 60 * 60 * 1000) {
    target = new Date(year + 1, targetMonth - 1, 1);
  }
  return Math.max(0, Math.ceil((target.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
}

export function buildWidgetSnapshot(args: {
  hotels: Hotel[];
  shortlist: string[];
  tripCollections: TripCollection[];
  videos: VideoItem[];
}): StayOddsWidgetSnapshot {
  const { hotels, shortlist, tripCollections, videos } = args;
  const byId = new Map<string, Hotel>();
  for (const h of hotels) byId.set(h.id, h);

  // 1. Next upcoming trip
  let upcomingTrip: WidgetTripSnapshot | null = null;
  // the built-in example trip is not the user's own trip, so widgets, Siri and the Watch never show it as "your next trip"
  const ownTrips = tripCollections.filter((t) => t.id !== 'trip_showcase_asia_maldives');
  const firstTrip = ownTrips.find((t) => t.hotelIds.length > 0) ?? ownTrips[0];
  if (firstTrip) {
    const daysUntil = estimateDaysUntilMonth(firstTrip.targetMonth);
    const stops: WidgetTripStop[] = firstTrip.hotelIds
      .slice(0, 6)
      .map((hid) => byId.get(hid))
      .filter((h): h is Hotel => Boolean(h))
      .map((h) => ({
        id: h.id,
        name: h.name,
        location: h.location,
        country: h.country,
        stayOdds: computeStayOdds(h).greatStayOdds,
        nights: 3,
      }));
    upcomingTrip = {
      id: firstTrip.id,
      name: firstTrip.name,
      targetMonth: firstTrip.targetMonth,
      daysUntil,
      isUrgent: daysUntil != null && daysUntil <= 7,
      stopCount: firstTrip.hotelIds.length,
      stops,
      deepLink: 'stayodds://trips',
    };
  }

  // 2. Top 5 shortlisted hotels (fall back to top StayOdds hotels if shortlist is empty)
  const shortlistHotels: Hotel[] = [];
  for (const id of shortlist) {
    const h = byId.get(id);
    if (h) shortlistHotels.push(h);
    if (shortlistHotels.length >= 5) break;
  }
  if (shortlistHotels.length === 0 && hotels.length > 0) {
    const topFallback = [...hotels]
      .filter((h) => (h.verifiedGuest?.licensed?.normalized100 ?? 0) >= 92)
      .slice(0, 5);
    shortlistHotels.push(...topFallback);
  }

  const mappedShortlist: WidgetHotelSnapshot[] = shortlistHotels.map((h) => {
    const odds = computeStayOdds(h);
    const awards = getVerifiedAwards(h);
    const delta = odds.opinionGap.delta100;
    const gapLabel =
      delta != null
        ? delta > 0
          ? `+${delta} Guests`
          : delta < 0
          ? `${delta} Gap`
          : 'Aligned'
        : null;
    const awardLabel = awards[0]?.label || awards[0]?.awardBody || null;
    return {
      id: h.id,
      name: h.name,
      location: h.location,
      country: h.country,
      stayOdds: odds.greatStayOdds,
      guestScore: odds.guest100 ?? null,
      criticScore: odds.critic100 ?? null,
      gapDelta: delta ?? null,
      gapLabel,
      awardLabel,
      deepLink: `stayodds://hotel/${encodeURIComponent(h.id)}`,
    };
  });

  // 3. Latest filmed review
  let latestFilm: WidgetFilmSnapshot | null = null;
  const firstVideo = videos[0];
  if (firstVideo) {
    const linkedHotel = hotels.find(
      (h) =>
        h.visitedByUs &&
        (firstVideo.title.toLowerCase().includes(h.name.toLowerCase()) ||
          (h.videoId && firstVideo.id && h.videoId === firstVideo.id))
    );
    latestFilm = {
      id: firstVideo.id,
      title: firstVideo.title,
      hotelId: linkedHotel?.id,
      hotelName: linkedHotel?.name,
      stayOdds: linkedHotel ? computeStayOdds(linkedHotel).greatStayOdds : null,
      publishedLabel: firstVideo.publishedDate?.slice(0, 10),
      deepLink: linkedHotel ? `stayodds://hotel/${encodeURIComponent(linkedHotel.id)}` : 'stayodds://watch',
    };
  }

  return {
    updatedAt: Date.now(),
    upcomingTrip,
    shortlist: mappedShortlist,
    latestFilm,
  };
}

let lastPayloadHash = '';
let spotlightIndexedCount = 0;

export async function syncWidgetsAndWatch(args: {
  hotels: Hotel[];
  shortlist: string[];
  tripCollections: TripCollection[];
  videos: VideoItem[];
}): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const snapshot = buildWidgetSnapshot(args);
    const json = JSON.stringify(snapshot);
    const bridge = getNativeBridge();

    if (json !== lastPayloadHash) {
      lastPayloadHash = json;
      if (bridge?.syncSnapshot) {
        await bridge.syncSnapshot(json, APP_GROUP_ID);
      }
    }

    // Index top curated hotels into iOS CoreSpotlight once per session when native bridge supports it
    if (
      Platform.OS === 'ios' &&
      bridge?.indexSpotlight &&
      args.hotels.length > 0 &&
      spotlightIndexedCount === 0
    ) {
      spotlightIndexedCount = args.hotels.length;
      const topSpotlight = args.hotels.slice(0, 600).map((h) => ({
        id: h.id,
        name: h.name,
        location: h.location,
        country: h.country,
        stayOdds: computeStayOdds(h).greatStayOdds,
      }));
      void bridge.indexSpotlight(JSON.stringify(topSpotlight)).catch(() => {});
    }
  } catch {
    // Never interrupt app UX if widget bridge is unavailable
  }
}

export async function startTripLiveActivity(payload: LiveActivityPayload): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.startLiveActivity) return false;
    return await bridge.startLiveActivity({
      ...payload,
      stayOdds: payload.stayOdds ?? undefined,
    });
  } catch {
    return false;
  }
}

export async function endTripLiveActivity(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.endLiveActivity) return false;
    return await bridge.endLiveActivity();
  } catch {
    return false;
  }
}

export async function getMaterialYouPalette(): Promise<MaterialYouPalette | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.getMaterialYouPalette) return null;
    return await bridge.getMaterialYouPalette();
  } catch {
    return null;
  }
}

export async function startAndroidLiveFlightNotification(payload: {
  title: string;
  subtitle: string;
  hasStarlink?: boolean;
  progress?: number;
  deepLink?: string;
}): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.startLiveFlightNotification) return false;
    return await bridge.startLiveFlightNotification(payload);
  } catch {
    return false;
  }
}

export async function endAndroidLiveFlightNotification(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const bridge = getNativeBridge();
    if (!bridge?.endLiveFlightNotification) return false;
    return await bridge.endLiveFlightNotification();
  } catch {
    return false;
  }
}
