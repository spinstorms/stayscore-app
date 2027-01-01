import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';
import { airportByCode } from './airports';
import { isDemoLeg, readTripMeta } from './demoTrip';
import { legTimes } from './homeTime';
import { afterGuide } from './homeWalk';
import { computeStayOdds } from './scoring';
import { allTripLegs, type TransportLeg } from './tripExport';
import type { Hotel } from './types';
import { t } from './i18n';

/**
 * N97 (Oliver 11 Dec): travel-day geofences that work with the app closed. For a flight landing in the next two days
 * (or in the last few hours): one fence around the arrival airport (leaving it hands the Lock Screen card on to the
 * hotel and offers directions) and one around the hotel nearest that airport (arriving ends the flight card with a
 * welcome). Needs "Always" location: asked once, after StayOdds has said why. Everything stays on the phone.
 * Builds without the native part (before N97) simply skip this.
 */
type Bridge = {
  setTripFences?: (f: Record<string, unknown>[]) => Promise<void>;
  requestAlwaysLocation?: () => Promise<string>;
  nearbyStatus?: () => Promise<{ status?: string; background?: boolean }>;
};
const ASKED_KEY = 'stayodds_trip_fences_asked_v1';
let asking = false;

function bridge(): Bridge | null {
  if (Platform.OS === 'web') return null;
  try {
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as Bridge | null;
  } catch {
    return null;
  }
}

export async function syncTripFences(hotels: Hotel[], trips: { id: string; hotelIds: string[] }[], homeZone = 'Europe/London'): Promise<void> {
  const b = bridge();
  if (!b?.setTripFences) return;
  const meta: Record<string, any> = readTripMeta(await AsyncStorage.getItem('stayodds_trip_plan_meta_v2'));
  const now = Date.now();
  const byId = new Map(hotels.map((h) => [h.id, h]));
  const fences: Record<string, unknown>[] = [];
  // flying on from an airport is not arriving there: taking off from Dubai for Bangkok said "Welcome to Dubai", and the Friday
  // flight out of London said "Welcome to London" for Sunday's landing (1 Jan 2027)
  const offs = Object.values(meta || {}).flatMap((m) => allTripLegs(m)).flatMap((l: TransportLeg) => {
    const at = l.mode === 'flight' && l.date && l.departTime && !isDemoLeg(l) ? legTimes(l, homeZone).depart?.getTime() : undefined;
    return at && l.fromCode ? [{ code: l.fromCode, at }] : [];
  });
  for (const [tripId, m] of Object.entries(meta || {})) {
    const legs = allTripLegs(m);
    for (const leg of legs) {
      if (leg.mode !== 'flight' || !leg.date || !leg.departTime || isDemoLeg(leg)) continue;
      const lt = legTimes(leg, homeZone);
      const arr = lt.arrive?.getTime();
      if (!arr || arr < now - 6 * 3600000 || arr > now + 48 * 3600000) continue;
      const ap = airportByCode(leg.toCode);
      if (!ap) continue;
      const trip = trips.find((t) => t.id === tripId);
      let stay: Hotel | null = null;
      let bd = Infinity;
      for (const id of trip?.hotelIds ?? []) {
        const h = byId.get(id);
        if (!h || typeof h.lat !== 'number') continue;
        const d = (h.lat - ap.lat) ** 2 + (h.lng - ap.lng) ** 2;
        if (d < bd) { bd = d; stay = h; }
      }
      if (bd > 9) stay = null;
      const place = lt.arrivePlace || leg.toCode || '';
      const fliesOn = offs.some((o) => o.code === leg.toCode && (o.at < arr ? o.at > now : o.at < arr + 24 * 3600000));
      if (!fliesOn) fences.push({
        id: `air_${leg.toCode}_${leg.date}`,
        kind: 'leaveAirport',
        lat: ap.lat,
        lng: ap.lng,
        radius: 4000,
        ...(stay?.name ? { hotel: stay.name } : {}),
        title: t('Welcome to {0}', { 0: place }),
        body: stay ? t('Tap for directions to {0}.', { 0: stay.name }) : t('Your trip is in StayOdds.'),
        url: stay ? (Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${stay.lat},${stay.lng}` : `https://www.google.com/maps/dir/?api=1&destination=${stay.lat},${stay.lng}`) : 'stayodds://trips',
      });
      if (stay) {
        const score = computeStayOdds(stay).greatStayOdds;
        fences.push({
          id: `hotel_${stay.id}`,
          kind: 'arriveHotel',
          lat: stay.lat,
          lng: stay.lng,
          radius: 300,
          title: t('Welcome to {0}', { 0: stay.name }),
          body: `${score != null ? `${score}% StayOdds. ` : ''}${t("See what's around you in StayOdds.")}`,
          url: `stayodds://hotel/${encodeURIComponent(stay.id)}`,
        });
      }
    }
  }
  // iOS saves these in UserDefaults, which aborts the whole app on a null (NSNull) or any non plist value
  // (1.3.6 crashed at launch, 11 Dec): keep only strings and finite numbers
  const clean = (list: Record<string, unknown>[]) =>
    list.slice(0, 4).map((f) => Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)))));
  try {
    await b.setTripFences(clean(fences));
  } catch {
    return;
  }
  if (!fences.length || !b.requestAlwaysLocation) return;
  // ask for "Always" once, after saying why (Apple and Google both want the reason first)
  const st = await b.nearbyStatus?.().catch(() => null);
  if (st?.status === 'always' || st?.background) return;
  if (asking || (await AsyncStorage.getItem(ASKED_KEY))) return;
  // never on top of the welcome guide (a new phone with a flight added, 29 Dec 2026)
  asking = true;
  const clear = await afterGuide();
  asking = false;
  if (!clear) return;
  await AsyncStorage.setItem(ASKED_KEY, '1');
  Alert.alert(
    t('Follow your travel day'),
    t("StayOdds can tell when you've left the airport and reached your hotel, even with the app closed, so your Lock Screen card moves on and you get directions. StayOdds never saves your location on its servers."),
    [
      { text: t('Not now'), style: 'cancel' },
      { text: t('Continue'), onPress: () => void b.requestAlwaysLocation?.().then(() => b.setTripFences?.(clean(fences))).catch(() => undefined) },
    ]
  );
}
