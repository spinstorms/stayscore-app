import { calendarDaysUntil } from '../lib/countdown';
import { useFoldColumns } from '../lib/layout';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../lib/SystemIcon';
import { SmoothShade } from './SmoothShade';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Image as ExpoImage } from './SafeImage';
import { PixelRatio, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PressableBounce } from './Motion';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { demoFlightState, isDemoLeg, onDemoLiveChange, readTripMeta, type DemoFlightState } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { DemoTripRibbon } from './DemoTripRibbon';
import { computeStayOdds } from '../lib/scoring';
import type { TripCollection } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { allTripLegs, type TransportLeg } from '../lib/tripExport';
import type { Hotel, VideoItem } from '../lib/types';
import { openExternalUrl } from '../lib/api';
import { awayFromHome, legTimes, useHomeNow, useHomeTimeZone } from '../lib/homeTime';
import { applyLiveTimes, useLiveFlight } from '../lib/flightStatus';
import { FlightShareCardModal } from './FlightShareCardModal';
import { Tiles } from './FlipClock';
import { NearbyTopCard } from './NearbyTopCard';
import { TravelBoardsButton } from './TravelBoardsButton';
import { BrandPlate } from './BrandPlate';
import { SotdPhotoTile, TripPhotoTile, untilLabel, useHomeTrip } from './ScoreOfTheDay';
import { TripRouteMap } from './TripRouteMap';
import { dkTone } from '../lib/appearance';

export type NextFlight = { leg: TransportLeg; tripId: string; at: number; demo: boolean };

/** Each trip's next flight still to come (from the trip planner's saved legs), and the soonest overall. */
export function useTripFlights(trips: TripCollection[]): { best: NextFlight | null; byTrip: Record<string, NextFlight> } {
  const [state, setState] = useState<{ best: NextFlight | null; byTrip: Record<string, NextFlight> }>({ best: null, byTrip: {} });
  const ids = trips.map((tr) => tr.id).join('|');
  // read again whenever Home comes back into view: a new install only saves the example trip's flights once the
  // trip planner has opened, and a flight added there should show here straight away
  const [tick, setTick] = useState(0);
  useFocusEffect(useCallback(() => setTick((n) => n + 1), []));
  useEffect(() => {
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const meta: Record<string, any> = readTripMeta(raw);
        const now = Date.now();
        let best: NextFlight | null = null;
        const byTrip: Record<string, NextFlight> = {};
        for (const tr of trips) {
          const m = meta?.[tr.id];
          if (!m) continue;
          const legs: TransportLeg[] = allTripLegs(m);
          const times = legs
            .filter((leg) => leg.mode === 'flight' && !!leg.date)
            .map((leg) => {
              const lt = legTimes(leg, 'Europe/London');
              const at = lt.depart?.getTime() ?? new Date(`${leg.date}T${leg.departTime || '12:00'}:00`).getTime();
              return { leg, at, lands: lt.arrive?.getTime() ?? at + 4 * 3600000 };
            });
          for (const { leg, at, lands } of times) {
            // keep a flight until 3 h after it lands, so the Home card can follow it in the air and after landing
            // (Oliver 11 Dec on BA800: it dropped off at take-off, so the card never showed "in the air")
            if (!Number.isFinite(at) || lands + 3 * 3600000 < now) continue;
            // once it has landed, a connection (a later flight of this trip leaving within 12 h) takes over straight
            // away: at Warsaw the card still said "Welcome to Warsaw" for LO 492 with LO 1285 to board (Oliver 19 Dec)
            if (lands <= now && times.some((o) => o.leg !== leg && o.at > at && o.at - now < 12 * 3600000 && o.lands > now)) continue;
            const demo = isDemoLeg(leg);
            const f = { leg, tripId: tr.id, at, demo };
            if (!byTrip[tr.id] || at < byTrip[tr.id].at) byTrip[tr.id] = f;
            // a real flight always beats the example trip's
            if (!best || (best.demo && !demo) || (best.demo === demo && at < best.at)) best = f;
          }
        }
        setState({ best, byTrip });
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, tick]);
  return state;
}

/** The soonest flight still to come across every trip. */
export function useNextFlight(trips: TripCollection[]): NextFlight | null {
  return useTripFlights(trips).best;
}

/** Trips with stops, in the order Home pages through them: the one with the next flight first, the example trip last. */
export function useTripList(hotels: Hotel[], trips: TripCollection[]): TripCollection[] {
  const { best } = useTripFlights(trips);
  const known = useMemo(() => new Set(hotels.map((h) => h.id)), [hotels]);
  return useMemo(() => {
    const withStops = trips.filter((tr) => tr.hotelIds.some((id) => known.has(id)));
    const rank = (tr: TripCollection) => (best && tr.id === best.tripId ? 0 : tr.id === 'trip_showcase_asia_maldives' ? 2 : 1);
    return [...withStops].sort((a, b) => rank(a) - rank(b));
  }, [trips, known, best]);
}

/** Dark card: next flight's departure time, route and landing, then the trip it belongs to with its score. */
/**
 * "Share" on the Home flight cards: opens the same flight share card as the trip planner (Trip / Flight / Hotel
 * designs). Oliver 11 Dec: the Home card had no share button.
 */
/** Flights (Oliver 13 Dec): next to Share on the Home flight cards, opens every flight in your trips */
function FlightsChip() {
  return (
    <PressableBounce scaleTo={0.94}
      onPress={() => {
        lightImpact();
        (require('expo-router') as typeof import('expo-router')).router.push('/flights' as never);
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('All flights')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}
    >
      <Ionicons name="airplane" size={14} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' }}>{t('Flights')}</Text>
    </PressableBounce>
  );
}

function ShareFlightChip({ leg, stayHotel, demo = false }: { leg: TransportLeg; stayHotel?: Hotel | null; demo?: boolean }) {
  const homeZone = useHomeTimeZone();
  const [open, setOpen] = useState(false);
  const lt = legTimes(leg, homeZone);
  const live = useLiveFlight(demo ? undefined : leg.carrier, leg.date, lt.depart ?? undefined, lt.arrive && !lt.estimated ? lt.arrive : undefined);
  if (!leg.fromCode || !leg.toCode) return null;
  return (
    <>
      <PressableBounce scaleTo={0.94}
        onPress={() => {
          lightImpact();
          setOpen(true);
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('Share this flight')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}
      >
        <Ionicons name="share-outline" size={14} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' }}>{t('Share')}</Text>
      </PressableBounce>
      {open ? (
        <FlightShareCardModal
          visible
          onClose={() => setOpen(false)}
          info={{ lt: applyLiveTimes(lt, live), live, carrier: leg.carrier, date: leg.date, fromCode: leg.fromCode, toCode: leg.toCode, stayHotel }}
        />
      ) : null}
    </>
  );
}

export function NextFlightCard({ hotels, trips, onOpen, fill = false }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void; fill?: boolean }) {
  const next = useNextFlight(trips);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const trip = next ? trips.find((tr) => tr.id === next.tripId) : undefined;
  const scores = (trip?.hotelIds ?? [])
    .map((id) => byId.get(id))
    .filter((h): h is Hotel => Boolean(h))
    .map((h) => computeStayOdds(h).greatStayOdds)
    .filter((x): x is number => typeof x === 'number');
  const tripScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  // the hotel you're flying to (the trip's first stop) as the card's picture; with no flight yet, the first stop of
  // the trip Home features, else the best-scored hotel with a photo, so the card is never a plain black box
  // (Oliver 9 Dec: "that doesn't look good, we need to have something in that box")
  const home = useHomeTrip(hotels, trips, 0);
  const fallback = useMemo(() => {
    if (home.stops[0]) return home.stops[0];
    let best: Hotel | undefined;
    let bestScore = -1;
    for (const h of hotels) {
      if (!h.thumbnail) continue;
      const sc = computeStayOdds(h).greatStayOdds ?? 0;
      if (sc > bestScore) { best = h; bestScore = sc; }
    }
    return best;
  }, [home.stops, hotels]);
  const cover = (trip ? trip.hotelIds.map((id) => byId.get(id)).find((h): h is Hotel => Boolean(h)) : undefined) ?? (next ? undefined : fallback);
  const days = next ? Math.floor((new Date(next.leg.date + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000) : null;
  const when = days == null ? '' : days <= 0 ? t('TODAY') : days === 1 ? t('TOMORROW') : `${t('IN')} ${days} ${t('DAYS')}`;
  return (
    <PressableBounce scaleTo={0.97} wrapStyle={fill ? { flex: 1 } : undefined}
      onPress={() => {
        lightImpact();
        onOpen();
      }}
      accessibilityRole="button"
      android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
      style={{ backgroundColor: Platform.OS === 'android' ? '#2A211C' : '#141210', borderRadius: Platform.OS === 'android' ? 28 : 22, padding: 16, overflow: 'hidden', minHeight: 170, justifyContent: 'flex-end', flex: fill ? 1 : undefined }}
    >
      {cover ? (
        <>
          <ExpoImage source={resolveHotelPhotoSource(cover.id, cover.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          <SmoothShade stops={[[0.00, 0.45], [0.17, 0.35], [0.33, 0.4], [0.50, 0.6], [0.67, 0.78], [0.83, 0.88], [1.00, 0.92]]} />
        </>
      ) : null}
      {next ? (
        <>
          <Text style={{ color: '#FFB38F', fontSize: 11, fontWeight: '900', letterSpacing: 1 }} numberOfLines={1}>
            {next.demo ? t('EXAMPLE FLIGHT') : t('NEXT FLIGHT')} · {when}
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: 1, marginTop: 2, fontVariant: ['tabular-nums'] }}>
            {next.leg.departTime || '--:--'}
          </Text>
          <Text style={{ color: '#C9BFB3', fontSize: 13, fontWeight: '600' }} numberOfLines={2}>
            {[next.leg.carrier, next.leg.fromCode && next.leg.toCode ? `${next.leg.fromCode} → ${next.leg.toCode}` : null, next.leg.arriveTime ? `${t('lands')} ${next.leg.arriveTime}` : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {trip ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderTopWidth: 1, borderTopColor: '#3A332D', marginTop: 12, paddingTop: 10 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800', flex: 1 }} numberOfLines={1}>
                {trip.name}
              </Text>
              {tripScore != null ? <Text style={{ color: '#FF8B5E', fontSize: 20, fontWeight: '900', marginRight: 10 }}>{tripScore}%</Text> : null}
              <View style={{ marginRight: 8 }}><FlightsChip /></View>
              <ShareFlightChip leg={next.leg} stayHotel={cover ?? null} demo={next.demo} />
            </View>
          ) : null}
        </>
      ) : (
        <>
          <Text style={{ color: '#FFB38F', fontSize: 11, fontWeight: '900', letterSpacing: 1 }} numberOfLines={1}>
            {t('YOUR NEXT FLIGHT')}
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', marginTop: 4 }} numberOfLines={2}>
            {t('Flying somewhere?')}
          </Text>
          <Text style={{ color: '#E4DBD0', fontSize: 13.5, fontWeight: '600', marginTop: 4, lineHeight: 19 }} numberOfLines={3}>
            {t('Add your flight to a trip. The countdown, gate and landing time show here and on your Lock Screen.')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#E8541E', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 }}>
              <Ionicons name="airplane" size={15} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>{t('Add a flight')}</Text>
            </View>
            {cover ? (
              <Text style={{ color: '#C9BFB3', fontSize: 11.5, fontWeight: '700', flexShrink: 1, marginLeft: 10, textAlign: 'right' }} numberOfLines={1}>
                {cover.name}
              </Text>
            ) : null}
          </View>
        </>
      )}
    </PressableBounce>
  );
}

/** The trip on the map, as a big rounded tile (iPad Home). */
export function TripMapTile({ hotels, trips, height, onOpen, flex = 1.55, children, glance = false, tripId, hotelCards = false, coverRight = 0, logoPins = false, flyTop }: { hotels: Hotel[]; trips: TripCollection[]; height: number; onOpen: () => void; flex?: number; children?: React.ReactNode; glance?: boolean; tripId?: string; hotelCards?: boolean; coverRight?: number; logoPins?: boolean; flyTop?: number }) {
  const home = useHomeTrip(hotels, trips, 0);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const picked = tripId ? trips.find((tr) => tr.id === tripId) : undefined;
  const stops = picked ? picked.hotelIds.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h)) : home.stops;
  const scores = stops.map((h) => computeStayOdds(h).greatStayOdds).filter((x): x is number => typeof x === 'number');
  const tripScore = picked ? (scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null) : home.tripScore;
  const geo = stops.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng));
  const { isDark } = useThemeColors();
  if (geo.length < 1) return null;
  return (
    <View style={{ flex, height, borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: isDark ? dkTone('#0B0D12') : '#0B0D12' }}>
      <TripRouteMap
        stops={geo}
        totalNights={0}
        estimatedTotal={null}
        avgOdds={tripScore}
        height={height}
        bottomInset={12}
        glance={glance}
        satellite
        hotelCards={hotelCards}
        logoPins={logoPins}
        flyTop={flyTop}
        coverRight={coverRight}
        onOpenFullMap={onOpen}
        onSelectStop={onOpen}
      />
      {children}
      <DemoTripRibbon tripId={picked ? picked.id : home.trip?.id} floating />
    </View>
  );
}

/** The hotel you check into next: the first stop of the trip with the next flight (or your first trip). */
function useNextHotel(hotels: Hotel[], trips: TripCollection[], pickId?: string) {
  const next = useNextFlight(trips);
  const home = useHomeTrip(hotels, trips, 0);
  const [meta, setMeta] = useState<{ start?: string; nights?: number } | null>(null);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const trip = (pickId ? trips.find((tr) => tr.id === pickId) : undefined) ?? (next ? trips.find((tr) => tr.id === next.tripId) : undefined) ?? home.trip;
  const hotel = trip ? trip.hotelIds.map((id) => byId.get(id)).find((h): h is Hotel => Boolean(h)) : undefined;
  const tripId = trip?.id;
  const hotelId = hotel?.id;
  useEffect(() => {
    if (!tripId) return;
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const m = readTripMeta(raw)[tripId];
        setMeta({ start: m?.startDate, nights: hotelId ? m?.nightsByHotel?.[hotelId] : undefined });
      })
      .catch(() => undefined);
  }, [tripId, hotelId]);
  return { trip, hotel, start: meta?.start, nights: meta?.nights ?? 3 };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Photo card: the hotel you check into next, its score, the date and nights. Opens the trip planner. */
export function NextHotelCard({ hotels, trips, onOpen, height = 150 }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void; height?: number }) {
  const { hotel, start, nights } = useNextHotel(hotels, trips);
  if (!hotel) return null;
  const odds = computeStayOdds(hotel).greatStayOdds;
  const d = start && /^\d{4}-\d{2}-\d{2}$/.test(start) ? `${Number(start.slice(8, 10))} ${MONTHS[Number(start.slice(5, 7)) - 1]}` : null;
  return (
    <PressableBounce scaleTo={0.97}
      onPress={() => {
        lightImpact();
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${t('Checking in at')} ${hotel.name}`}
      android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
      style={{ height, borderRadius: Platform.OS === 'android' ? 24 : 20, overflow: 'hidden', backgroundColor: '#1D1916', justifyContent: 'flex-end' }}
    >
      <ExpoImage source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
      <SmoothShade stops={[[0.00, 0.25], [0.25, 0.1], [0.50, 0.2], [0.75, 0.5], [1.00, 0.78]]} />
      {odds != null ? (
        <View style={{ position: 'absolute', right: 10, top: 10, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }}>{odds}%</Text>
        </View>
      ) : null}
      <View style={{ padding: 12 }}>
        <Text style={{ color: '#FFB38F', fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>{t('CHECKING IN')}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }} numberOfLines={1}>
          {hotel.name}
        </Text>
        <Text style={{ color: '#E5DED6', fontSize: 11.5, fontWeight: '600' }} numberOfLines={1}>
          {[d, `${nights} ${nights === 1 ? t('night') : t('nights')}`].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </PressableBounce>
  );
}

/**
 * "Your next trip" panel (iPad): its own warm colour so it reads as one block, solid behind the text so it's
 * easy to read. The next flight (big departure time, route, landing), the hotel you check into (photo, score,
 * date, nights), a small satellite map of the trip and one tap to the trip planner.
 */
/**
 * The check-in card, laid out like the check-in Live Activity: the hotel's photo, its logo and CHECK-IN with the score
 * pill on top, then "Checking in at", the name, the date and the countdown, a dot for each night. Shown with the flight
 * card on iPhone, iPad, the open Duo and Android. fill: grows to fill its column.
 */
export function CheckInCard({ hotels, trips, tripId, onOpen, fill = false, marginBottom = 16 }: { hotels: Hotel[]; trips: TripCollection[]; tripId?: string; onOpen: () => void; fill?: boolean; marginBottom?: number }) {
  const { hotel, start, nights } = useNextHotel(hotels, trips, tripId);
  if (!hotel) return null;
  const odds = computeStayOdds(hotel).greatStayOdds;
  const d = start && /^\d{4}-\d{2}-\d{2}$/.test(start) ? `${Number(start.slice(8, 10))} ${MONTHS[Number(start.slice(5, 7)) - 1]}` : null;
  // calendar days, the same count as the trip card (noon + ceil said one more; QA 12 Dec)
  const checkInDays = start && /^\d{4}-\d{2}-\d{2}$/.test(start) ? calendarDaysUntil(start) : null;
  return (
    <PressableBounce scaleTo={0.97} wrapStyle={{ flex: fill ? 1 : undefined, marginBottom }}
    onPress={() => {
      lightImpact();
      onOpen();
    }}
    accessibilityRole="button"
    accessibilityLabel={`${t('Checking in at')} ${hotel.name}${d ? `, ${d}` : ''}, ${nights} ${nights === 1 ? t('night') : t('nights')}${odds != null ? `, ${odds}% StayOdds` : ''}`}
    style={{ minHeight: 200, borderRadius: Platform.OS === 'android' ? 28 : 32, overflow: 'hidden', backgroundColor: '#000000', padding: 16, justifyContent: 'space-between', gap: 14, flex: fill ? 1 : undefined }}
  >
    <ExpoImage source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
    <SmoothShade stops={[[0.0, 0.72], [0.22, 0.45], [0.45, 0.42], [0.7, 0.78], [1.0, 0.92]]} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={14} maxWidth={84} />
      <Text style={{ color: '#FFB38F', fontSize: 12, fontWeight: '900', letterSpacing: 0.8, flexShrink: 1 }} numberOfLines={1}>
        {t('CHECK-IN')}
      </Text>
      <View style={{ flex: 1 }} />
      {odds != null ? (
        <View style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{odds}%</Text>
        </View>
      ) : null}
    </View>
    <View>
      <Text style={{ color: '#E6DED4', fontSize: 12, fontWeight: '800' }}>{t('Checking in at')}</Text>
      <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '900' }} numberOfLines={2}>
        {hotel.name}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 6, gap: 10 }}>
        <View style={{ gap: 5, flexShrink: 1 }}>
          {d ? <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '700' }}>{d}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {Array.from({ length: Math.min(nights, 10) }).map((_, k) => (
              <View key={k} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.7)' }} />
            ))}
            <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '800', marginLeft: 2 }}>
              {nights} {nights === 1 ? t('night') : t('nights')}
            </Text>
          </View>
        </View>
        {checkInDays != null && checkInDays >= 0 ? (
          <Text style={{ color: '#FF8C5A', fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{checkInDays === 0 ? t('TODAY') : checkInDays === 1 ? t('TOMORROW') : `${t('IN')} ${checkInDays >= 365 ? untilLabel(checkInDays) : `${checkInDays} ${t('DAYS')}`}`}</Text>
        ) : null}
      </View>
    </View>
  </PressableBounce>
  );
}

export function NextTripPanel({ hotels, trips, onOpen, horizontal = false, compact = false, tripId, belowMap = false }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void; horizontal?: boolean; compact?: boolean; tripId?: string; belowMap?: boolean }) {
  const flights = useTripFlights(trips);
  const { trip, hotel, start, nights } = useNextHotel(hotels, trips, tripId);
  // the flight shown belongs to the trip shown (never another trip's flight)
  const next = trip ? (flights.byTrip[trip.id] ?? null) : flights.best;
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  if (!trip) return null;
  const scores = trip.hotelIds
    .map((id) => byId.get(id))
    .filter((h): h is Hotel => Boolean(h))
    .map((h) => computeStayOdds(h).greatStayOdds)
    .filter((x): x is number => typeof x === 'number');
  const tripScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const odds = hotel ? computeStayOdds(hotel).greatStayOdds : null;
  const days = next ? Math.floor((new Date(next.leg.date + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000) : null;
  const when = days == null ? '' : days <= 0 ? t('TODAY') : days === 1 ? t('TOMORROW') : `${t('IN')} ${days} ${t('DAYS')}`;
  const d = start && /^\d{4}-\d{2}-\d{2}$/.test(start) ? `${Number(start.slice(8, 10))} ${MONTHS[Number(start.slice(5, 7)) - 1]}` : null;
  const PANEL = Platform.OS === 'android' ? '#2E211A' : '#271C16';
  const INNER = 'rgba(255,255,255,0.06)';

  // the approved departures-board card (split-flap local and UK times), not a plain line
  const flightBlock = next ? (
    <View style={{ flex: horizontal ? 1 : undefined }}>
      <FlightIslandCard hotels={hotels} trip={trip} next={next} onOpen={onOpen} marginBottom={0} hideRing={Boolean(hotel)} />
    </View>
  ) : null;

  const hotelBlock = hotel ? (
    <View style={{ flex: horizontal ? 1 : undefined }}>
      <CheckInCard hotels={hotels} trips={trips} tripId={trip.id} onOpen={onOpen} fill={horizontal} marginBottom={0} />
    </View>
  ) : null;

  const mapAndButton = (
    <View style={{ gap: 10, flex: horizontal ? 1 : undefined }}>
      <View style={{ flexDirection: 'row' }}>
        <TripMapTile hotels={hotels} trips={trips} tripId={trip.id} height={horizontal ? 104 : 130} onOpen={onOpen} flex={1} glance />
      </View>
      <PressableBounce
        onPress={() => {
          lightImpact();
          onOpen();
        }}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#E8501A', borderRadius: Platform.OS === 'android' ? 24 : 16, paddingVertical: 12 }}
      >
        <Ionicons name="globe-outline" size={17} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>{t('Open trip planner')}</Text>
      </PressableBounce>
    </View>
  );

  return (
    <View style={{ backgroundColor: PANEL, borderRadius: Platform.OS === 'android' ? 28 : 26, padding: 16, gap: 12, borderWidth: 1, borderColor: 'rgba(255,139,94,0.22)', flex: horizontal ? undefined : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', display: compact ? 'none' : 'flex' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: '#FFB38F', fontSize: 11, fontWeight: '900', letterSpacing: 1.2 }}>{t('YOUR NEXT TRIP')}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '900' }} numberOfLines={1}>
            {trip.name}
          </Text>
        </View>
        {tripScore != null ? <Text style={{ color: '#FF8B5E', fontSize: 30, fontWeight: '900' }}>{tripScore}%</Text> : null}
      </View>
      {belowMap ? (
        // under the globe (iPad portrait, QA 12 Dec): the flight and the check-in side by side at the same height, the
        // planner button across the foot; no little map, the globe right above already shows the trip
        <>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}>
            {next ? (
              <View style={{ flex: 1 }}>
                <FlightIslandCard hotels={hotels} trip={trip} next={next} onOpen={onOpen} marginBottom={0} hideRing={Boolean(hotel)} fill />
              </View>
            ) : null}
            {hotel ? (
              <View style={{ flex: 1 }}>
                <CheckInCard hotels={hotels} trips={trips} tripId={trip.id} onOpen={onOpen} fill marginBottom={0} />
              </View>
            ) : null}
          </View>
          <PressableBounce
            onPress={() => {
              lightImpact();
              onOpen();
            }}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#E8501A', borderRadius: Platform.OS === 'android' ? 24 : 16, minHeight: 54, paddingVertical: 12 }}
          >
            <Ionicons name="globe-outline" size={20} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }}>{t('Open trip planner')}</Text>
          </PressableBounce>
        </>
      ) : horizontal ? (
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}>
          {flightBlock}
          {hotelBlock}
          {mapAndButton}
        </View>
      ) : (
        <>
          {flightBlock}
          {hotelBlock}
          {compact ? null : <View style={{ flex: 1 }} />}
          {compact ? (
            <PressableBounce
              onPress={() => {
                lightImpact();
                onOpen();
              }}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#E8501A', borderRadius: Platform.OS === 'android' ? 24 : 16, minHeight: 54, paddingVertical: 12 }}
            >
              <Ionicons name="globe-outline" size={20} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }}>{t('Open trip planner')}</Text>
            </PressableBounce>
          ) : (
            mapAndButton
          )}
        </>
      )}
    </View>
  );
}

const AREA_WORDS = ['bali', 'lombok', 'gili', 'maldives', 'bangkok', 'thailand', 'tokyo', 'japan', 'dubai', 'seychelles', 'greece', 'italy', 'paris', 'london', 'switzerland', 'singapore', 'vietnam', 'krabi', 'koh samui', 'iceland'];

/** A clean hotel or destination photo for a film (never the busy YouTube thumbnail). */
function filmPhoto(v: VideoItem, hotels: Hotel[]) {
  const title = (v.title || '').toLowerCase();
  let h =
    hotels.find((x) => x.videoId && x.videoId === v.id && x.thumbnail) ||
    hotels.find((x) => {
      const short = x.name.split(',')[0].replace(/^The\s+/i, '').trim().toLowerCase();
      return short.length >= 5 && title.includes(short) && x.thumbnail;
    });
  if (!h) {
    const area = AREA_WORDS.find((w) => title.includes(w));
    if (area) h = hotels.find((x) => x.thumbnail && `${x.location} ${x.country}`.toLowerCase().includes(area) && x.visitedByUs) || hotels.find((x) => x.thumbnail && `${x.location} ${x.country}`.toLowerCase().includes(area));
  }
  return h ? resolveHotelPhotoSource(h.id, h.thumbnail) : require('../assets/images/hero/bali.jpg');
}

/** Our two newest filmed stays as big photo tiles; tap to watch on YouTube. */
export function LatestFilms({ hotels, videos, height = 240, fill = false, titleColor = '#F4EDE3', small = false }: { hotels: Hotel[]; videos: VideoItem[]; height?: number; fill?: boolean; titleColor?: string; small?: boolean }) {
  const films = videos.filter((v) => !v.isShort).slice(0, 2);
  if (!films.length) return null;
  return (
    <View style={{ gap: 10, flex: fill ? 1 : undefined }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="logo-youtube" size={small ? 16 : 18} color="#DC2626" />
        <Text style={{ color: titleColor, fontSize: small ? 17 : 20, fontWeight: '800', flex: 1 }}>{t('Our latest films')}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: small ? 10 : 16, flex: fill ? 1 : undefined, minHeight: fill ? height : undefined }}>
        {films.map((v, i) => (
          <PressableBounce scaleTo={0.97} wrapStyle={{ flex: 1 }}
            key={v.id}
            onPress={() => {
              lightImpact();
              openExternalUrl(v.url);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${t('Watch')}: ${v.title}`}
            style={{ flex: 1, height: fill ? undefined : height, borderRadius: Platform.OS === 'android' ? 28 : small ? 20 : 24, overflow: 'hidden', backgroundColor: '#1D1916', justifyContent: 'flex-end' }}
          >
            <ExpoImage source={filmPhoto(v, hotels)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            <SmoothShade stops={v.title.split(' | ')[0].length > 45 ? [[0.0, 0.35], [0.2, 0.15], [0.35, 0.25], [0.55, 0.55], [0.8, 0.78], [1.0, 0.86]] : [[0.0, 0.35], [0.2, 0.1], [0.4, 0.05], [0.6, 0.2], [0.8, 0.55], [1.0, 0.8]]} />
            <View style={{ position: 'absolute', left: small ? 10 : 16, top: small ? 10 : 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#DC2626', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Ionicons name="play" size={12} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.6 }}>{i === 0 ? t('NEW FILM') : t('FILMED STAY')}</Text>
            </View>
            <View style={{ padding: small ? 11 : 16 }}>
              {/* never cut with "…" (Oliver 4 Dec): the hook big, the hotel names after " | " on their own line,
                  and both shrink a little rather than truncate. A long title gets more lines, not smaller letters (Oliver
                  26 Dec: the Reykjavik EDITION title was squeezed into three and hard to read) */}
              <Text style={{ color: '#FFFFFF', fontSize: small ? 14.5 : 18, lineHeight: small ? 18 : 22, fontWeight: '900' }} numberOfLines={small ? 5 : 4} adjustsFontSizeToFit minimumFontScale={0.85}>
                {v.title.split(' | ')[0]}
              </Text>
              {v.title.includes(' | ') ? (
                <Text style={{ color: '#F4EDE3', fontSize: small ? 11.5 : 13, fontWeight: '800', marginTop: 2 }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {v.title.split(' | ').slice(1).join(' · ')}
                </Text>
              ) : null}
              {/* no view totals on videos (Oliver 5 Dec): a low count looks bad */}
            </View>
          </PressableBounce>
        ))}
      </View>
    </View>
  );
}

/** Trip buttons on the Home map (‹ Iceland · Thailand · … ›): the map and the trip details change together. */
function TripPager({ list, idx, onPick, right, alignLeft = false }: { list: TripCollection[]; idx: number; onPick: (i: number) => void; right: number; alignLeft?: boolean }) {
  if (list.length < 2) return null;
  const step = (d: number) => {
    lightImpact();
    onPick((idx + d + list.length) % list.length);
  };
  const setSel = onPick;
  return (
            <View style={alignLeft ? { position: 'absolute', top: 12, left: 12, right: right + 12, alignItems: 'flex-start' } : { position: 'absolute', top: 12, left: 140, right: Math.max(right, 140), alignItems: 'center' }} pointerEvents="box-none">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(20,17,15,0.88)', borderRadius: 999, padding: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' }}>
                <Pressable onPress={() => step(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Previous trip')} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' }}>
                  <Ionicons name="chevron-back" size={17} color="#FFFFFF" />
                </Pressable>
                {list.map((tr, i) => (
                  <PressableBounce scaleTo={0.94}
                    key={tr.id}
                    onPress={() => {
                      lightImpact();
                      setSel(i);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: i === idx }}
                    style={{ paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: i === idx ? '#E8501A' : 'transparent' }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }} numberOfLines={1}>
                      {tr.name}
                    </Text>
                  </PressableBounce>
                ))}
                <Pressable onPress={() => step(1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Next trip')} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' }}>
                  <Ionicons name="chevron-forward" size={17} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          
  );
}

/**
 * iPad Home top (idea 1 + Score of the Day): your next trip on a wide satellite map across the top, with
 * "Fly my trip" and the flight + hotel floating on it; then Score of the Day beside a smaller 2×2 near-you grid;
 * then our two newest films. Standard top tab bar, full width.
 */
export function WideHomeTop({ hotels, detailedHotels, trips, onOpenHotel, onOpenTrips, landscape, topPicks, videos = [] }: {
  hotels: Hotel[];
  detailedHotels: Hotel[];
  trips: TripCollection[];
  onOpenHotel: (h: Hotel) => void;
  onOpenTrips: () => void;
  landscape: boolean;
  topPicks?: Hotel[];
  videos?: VideoItem[];
}) {
  // the map grows to fit the flight and check-in panel over it: at 560 the panel ran off the bottom and cut the
  // Open trip planner button in half (Oliver's iPad, 17 Dec 2026)
  const [panelH, setPanelH] = useState(0);
  const mapH = landscape ? Math.max(520, panelH) : 580;
  const { colors } = useThemeColors();
  const list = useTripList(hotels, trips);
  const [sel, setSel] = useState(0);
  const idx = list.length ? Math.min(sel, list.length - 1) : 0;
  const cur = list[idx];
  const flights = useTripFlights(trips);
  const { width: winW, height: winH } = useWindowDimensions();
  const panelW = landscape ? Math.min(440, Math.round(winW * 0.36)) : 400;
  // an open foldable (Pixel Fold, Galaxy Fold): roughly square and under 900dp across, so a slightly shorter map
  const foldOpen = Math.min(winW, winH) < 900 && Math.max(winW, winH) / Math.min(winW, winH) < 1.35;
  if (Platform.OS === 'android' && foldOpen) {
    // an open foldable that reaches the tablet layout: the big map across the top, then Score of the Day beside the
    // trip shown on the map, near you, and our newest films, on the page colour. (Foldables normally get the iPhone
    // Duo layout; Android tablets get the iPad layout below, Oliver 5 Dec.)
    return (
      <View style={{ gap: 18, marginTop: 8, marginBottom: 18 }}>
        <View style={{ flexDirection: 'row' }}>
          <TripMapTile hotels={hotels} trips={trips} tripId={cur?.id} height={foldOpen ? (landscape ? 360 : 390) : landscape ? 440 : 480} onOpen={onOpenTrips} flex={1} hotelCards>
            <TripPager list={list} idx={idx} onPick={setSel} right={0} />
          </TripMapTile>
        </View>
        {/* Score of the Day stretches to the full height of the flight + check-in column (same size, Oliver 5 Dec) */}
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'stretch' }}>
          <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={landscape ? 320 : 340} stretch />
          {cur && flights.byTrip[cur.id] ? (
            <View style={{ flex: 1, gap: 12 }}>
              <FlightIslandCard hotels={hotels} trip={cur} next={flights.byTrip[cur.id]} onOpen={onOpenTrips} hideRing marginBottom={0} />
              <CheckInCard hotels={hotels} trips={trips} tripId={cur.id} onOpen={onOpenTrips} fill marginBottom={0} />
            </View>
          ) : (
            <TripPhotoTile hotels={hotels} trips={trips} tripId={cur?.id} onOpenTrips={onOpenTrips} height={landscape ? 320 : 340} showFlight />
          )}
        </View>
        <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={4} columns={4} fillWith={topPicks} />
        <LatestFilms hotels={hotels} videos={videos} height={landscape ? 230 : 210} titleColor={colors.inkPrimary} />
      </View>
    );
  }
  return (
    <View style={{ gap: 22, marginTop: 8, marginBottom: 22 }}>
      {/* the trip map, full width, with big hotel cards on it and the trip's own flight + hotel panel; page through your trips */}
      <View style={{ flexDirection: 'row' }}>
        {/* Gemini review (Oliver 5 Dec): the hotel shows as its small logo pin, not a big name card (the panel on the
            right already names it); the trip chips sit in the map's top-left corner, with Fly my trip under them */}
        {landscape ? (
          // the flight and check-in panel sits beside the globe, not on it: over the map it hid the right of the trip,
          // and more so with big text (Oliver's dad, iPad Pro landscape, 22 Dec 2026). The map is as tall as the panel.
          <View style={{ flex: 1, flexDirection: 'row', gap: 14, alignItems: 'stretch' }}>
            <TripMapTile hotels={hotels} trips={trips} tripId={cur?.id} height={mapH} onOpen={onOpenTrips} flex={1} logoPins flyTop={list.length > 1 ? 62 : 12}>
              <TripPager list={list} idx={idx} onPick={setSel} right={0} alignLeft />
            </TripMapTile>
            {cur ? (
              <View
                style={{ width: panelW, alignSelf: 'flex-start' }}
                onLayout={(e) => {
                  const h = Math.ceil(e.nativeEvent.layout.height);
                  if (Math.abs(h - panelH) > 2) setPanelH(h);
                }}
              >
                <NextTripPanel hotels={hotels} trips={trips} tripId={cur.id} onOpen={onOpenTrips} compact />
              </View>
            ) : null}
          </View>
        ) : (
          // portrait (QA 12 Dec): the panel over the globe left a narrow strip where the stops' plates overlapped and ran
          // under it, so the globe takes the full width and the flight and check-in sit side by side underneath
          <TripMapTile hotels={hotels} trips={trips} tripId={cur?.id} height={500} onOpen={onOpenTrips} flex={1} logoPins flyTop={list.length > 1 ? 62 : 12}>
            <TripPager list={list} idx={idx} onPick={setSel} right={0} alignLeft />
          </TripMapTile>
        )}
      </View>
      {!landscape && cur ? <NextTripPanel hotels={hotels} trips={trips} tripId={cur.id} onOpen={onOpenTrips} compact belowMap /> : null}
      {/* scores section on its own warm band, films on a deep red band, so the page reads in clear sections */}
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'stretch', backgroundColor: '#1E1713', borderRadius: 30, padding: 16, borderWidth: 1, borderColor: 'rgba(255,139,94,0.14)' }}>
        {/* both columns start with the same header row, so the titles share a baseline and the photos a top edge */}
        <View style={{ flex: 1, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 }}>
            <Ionicons name="trophy" size={15} color="#E8501A" />
            <Text style={{ color: '#F4EDE3', fontSize: 20, fontWeight: '700' }} accessibilityRole="header">
              {t('Score of the day')}
            </Text>
          </View>
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={landscape ? 500 : 430} stretch hideLabel />
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={6} columns={3} fillWith={topPicks} onDark flush />
        </View>
      </View>
      <View style={{ backgroundColor: '#22100F', borderRadius: 30, padding: 16, borderWidth: 1, borderColor: 'rgba(220,38,38,0.2)' }}>
        <LatestFilms hotels={hotels} videos={videos} height={landscape ? 260 : 230} />
      </View>
    </View>
  );
}

/**
 * The trip on the phone / Duo Home (redesign, Oliver 4 Dec: the old box with a map, title, score, flight row and
 * four photos was too busy). With a flight it repeats the flight Live Activity, so Home and the Dynamic Island look
 * like one thing: the destination photo in its ring, the route, the local landing time on flaps, departs / at home
 * as label-over-value, then the trip and its score. Without a flight it is a big photo of the trip with its score,
 * like Score of the Day above it. Tapping opens the trip planner.
 */
/** Home's trip card, with "Travel boards" above it while the trip is under way (any device: the boards were only on a fold) */
export function TripBox(props: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void; compact?: boolean }) {
  const next = useNextFlight(props.trips);
  const home = useHomeTrip(props.hotels, props.trips, 0);
  const tripId = (next ? props.trips.find((tr) => tr.id === next.tripId)?.id : undefined) ?? home.trip?.id;
  return (
    <>
      <TravelBoardsButton tripId={tripId} />
      <TripBoxCard {...props} />
    </>
  );
}

function TripBoxCard({ hotels, trips, onOpen, compact = false }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void; compact?: boolean }) {
  const next = useNextFlight(trips);
  const skipIdx = 0;
  const home = useHomeTrip(hotels, trips, skipIdx);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const flightTrip = next ? trips.find((tr) => tr.id === next.tripId) : undefined;
  const trip = flightTrip ?? home.trip;
  if (!trip) return null;
  if ((!next || next.tripId !== trip.id) && compact) {
    // half-open Duo: the card sits on the trip map, so no photo, just the trip and its score on black
    const st = trip.hotelIds.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h));
    const s2 = st.map((h) => computeStayOdds(h).greatStayOdds).filter((x): x is number => typeof x === 'number');
    const score = s2.length ? Math.round(s2.reduce((a, b) => a + b, 0) / s2.length) : null;
    return (
      <PressableBounce scaleTo={0.97} wrapStyle={{ marginBottom: 16 }}
        onPress={() => {
          lightImpact();
          onOpen();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${trip.name}. ${t('Trip score')} ${score ?? ''} percent`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#000000', borderRadius: 28, paddingHorizontal: 18, paddingVertical: 14 }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: '#FFB547', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }} numberOfLines={1}>
            {trip.id === 'trip_showcase_asia_maldives' ? t('DEMO TRIP') : t('YOUR TRIP')}
            {home.trip?.id === trip.id && home.days != null && home.days >= 0 ? ` · ${untilLabel(home.days)}` : ''}
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '900' }} numberOfLines={2}>
            {trip.name}
          </Text>
        </View>
        {score != null ? <Text style={{ color: '#FF8B5E', fontSize: 30, fontWeight: '900' }}>{score}%</Text> : null}
      </PressableBounce>
    );
  }
  if (!next || next.tripId !== trip.id) {
    return (
      <View style={{ flexDirection: 'row', marginBottom: 16 }}>
        <TripPhotoTile hotels={hotels} trips={trips} tripId={trip.id} onOpenTrips={onOpen} height={compact ? 190 : 210} />
      </View>
    );
  }
  if (compact) return <FlightIslandCard hotels={hotels} trip={trip} next={next} onOpen={onOpen} compact />;
  // the flight, then where you're staying, as the two Live Activities (the ring is left out: the hotel's photo is right below)
  return (
    <>
      <FlightIslandCard hotels={hotels} trip={trip} next={next} onOpen={onOpen} hideRing marginBottom={12} />
      <CheckInCard hotels={hotels} trips={trips} tripId={trip.id} onOpen={onOpen} />
    </>
  );
}

/**
 * The flight trip card, laid out like the flight Live Activity (photo ring · flight + route · city over the landing
 * flaps; departs · at home; the trip and its score). Used on every Home that has a trip with a flight: iPhone, iPad,
 * the Duo (open, half-open and folded) and Android tablets. fill: grows to fill its column, rows spread out.
 */
/** the demo flight's stage while the demo is playing (null otherwise), kept up to date */
function useDemoFlightState(on: boolean): DemoFlightState | null {
  const [st, setSt] = useState<DemoFlightState | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    const look = () => demoFlightState().then((x) => live && setSt(x)).catch(() => undefined);
    look();
    const off = onDemoLiveChange(look);
    return () => {
      live = false;
      off();
    };
  }, [on]);
  return on ? st : null;
}

export function FlightIslandCard({ hotels, trip, next, onOpen, compact = false, fill = false, marginBottom = 16, hideRing = false }: { hotels: Hotel[]; trip: TripCollection; next: NextFlight; onOpen: () => void; compact?: boolean; fill?: boolean; marginBottom?: number; hideRing?: boolean }) {
  const homeZone = useHomeTimeZone();
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const stops = trip.hotelIds.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h));
  const sc = stops.map((h) => computeStayOdds(h).greatStayOdds).filter((x): x is number => typeof x === 'number');
  const tripScore = sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : null;
  const leg = next.leg;
  // calendar days to the flight's own day, in whole days under a year like the flip strip and the trip card
  // ("DEPARTS IN 209 DAYS"; it said "DEPARTS · 7 MONTHS", QA 12 Dec)
  const days = calendarDaysUntil(leg.date);
  const when = days == null || days < 0 ? '' : days === 0 ? ` ${t('TODAY')}` : days === 1 ? ` ${t('TOMORROW')}` : ` ${t('IN')} ${days >= 365 ? untilLabel(days) : `${days} ${t('DAYS')}`}`;
  const demo = trip.id === 'trip_showcase_asia_maldives';
  const label = demo ? t('DEMO TRIP') : t('YOUR TRIP');
  const lt = legTimes(leg, homeZone);
  // the clock at home, live, whenever any part of the flight is on another clock (Oliver 20 Dec: home time at all times)
  const homeNow = useHomeNow(homeZone, awayFromHome(leg.fromCode, leg.toCode, homeZone));
  const city = (lt.arrivePlace || leg.toCode || '').toUpperCase();
  const photo = stops[0];
  const ring = compact ? 50 : 56;
  // Oliver 11 Dec (flying BA800): on the day the card should follow the flight like the Live Activity, with terminal,
  // gate, seat and live status, not sit on the times. From 24 h before take-off until 3 h after landing.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const demoSt = useDemoFlightState(demo);
  // with the landing time, so the Home card also gets the halfway check and the baggage belt after landing
  const live = useLiveFlight(demo ? undefined : leg.carrier, leg.date, lt.depart ?? undefined, lt.arrive && !lt.estimated ? lt.arrive : undefined);
  // the live times (late take-off, new landing) drive the countdown and the air/landed switch too, so "lands in" counts
  // to the same landing as the flaps, the Flights page and the Lock Screen (Oliver 19 Dec, LO 1285)
  const liveLt = applyLiveTimes(lt, live);
  const depMs = liveLt.depart?.getTime();
  const arrMs = liveLt.arrive && !lt.estimated ? liveLt.arrive.getTime() : depMs ? depMs + 3 * 3600000 : undefined;
  const dayOf = !demo && depMs != null && arrMs != null && now > depMs - 24 * 3600000 && now < arrMs + 3 * 3600000;
  const stage: 'before' | 'air' | 'landed' = !dayOf || now < (depMs ?? 0) ? 'before' : now < (arrMs ?? 0) ? 'air' : 'landed';
  const hm = (ms: number) => {
    const m = Math.max(0, Math.round(ms / 60000));
    return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
  };
  const hhmm = (iso: string | null | undefined) => (iso && iso.length >= 16 ? iso.slice(11, 16) : null);
  const delay = live?.depart.delay && live.depart.delay >= 5 ? live.depart.delay : 0;
  const cancelled = live?.flightStatus === 'cancelled';
  // the demo flight after "Delayed 45m": every time on the card moves with it, through take-off and landing (final
  // check 12 Dec, z-duo-03: "LANDED 21:35" with Bangkok 15:00 while the board said 22:20 / 15:45)
  const demoLate = demo && demoSt?.delayMinutes ? demoSt.delayMinutes : 0;
  const plusMin = (hm5: string | null | undefined, add: number) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(hm5 || '');
    if (!m || !add) return hm5 || null;
    const tot = (((+m[1] * 60 + +m[2] + add) % 1440) + 1440) % 1440;
    return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
  };
  const newDepart = delay ? hhmm(live?.depart.estimated) : demoLate ? plusMin(leg.departTime, demoLate) : null;
  const landLocal = plusMin((liveLt.arriveLocal || leg.arriveTime || '').split(' ')[0], demoLate) || '';
  // landing in home's time zone (Reykjavik in winter): no second, identical "at home" time; the flight length instead
  const sameZone = lt.diffLabel === 'same time';
  const homeTime = sameZone ? '' : plusMin((liveLt.arriveHome || '').split(' ')[0], demoLate) || '';
  const status = !live ? null : cancelled ? { text: t('Cancelled'), color: '#F87171' } : live.flightStatus === 'diverted' ? { text: t('Diverted'), color: '#F87171' } : delay ? { text: `${t('Late')} ${delay}m`, color: '#FBBF24' } : { text: t('On time'), color: '#4ADE80' };
  const tiles: { k: string; v: string; color?: string }[] = !dayOf
    ? []
    : stage === 'before'
      ? [
          { k: t('TERMINAL'), v: live?.depart.terminal || leg.terminal || '' },
          // the gate tile stays, with TBC, until the gate is out (Oliver 11 Dec: it just vanished)
          { k: t('GATE'), v: live?.depart.gate || leg.gate || (dayOf ? 'TBC' : '') },
          { k: t('SEAT'), v: leg.seat || '' },
          ...(status ? [{ k: t('STATUS'), v: status.text, color: status.color }] : []),
        ].filter((x) => x.v)
      : [
          { k: t('ARRIVES T'), v: live?.arrive.terminal || '' },
          { k: t('BELT'), v: live?.arrive.baggage || '' },
          { k: t('SEAT'), v: stage === 'air' ? leg.seat || '' : '' },
          // no LANDS tile: the flaps above already show the landing, from the same live times (it read the raw estimate,
          // "LANDS 01:37" under flaps saying 02:19 after a 39 min late take-off; Oliver 19 Dec, LO 1285)
        ].filter((x) => x.v);
  // the demo flight playing: the card follows it like the Lock Screen card (final test 12 Dec: Home said "Demo flight is
  // live" while this card said "Departs in 209 days")
  const departLabel = demo && demoSt
    ? demoSt.stage === 'air'
      ? t('IN THE AIR')
      : demoSt.stage === 'landed'
        ? t('LANDED')
        : `${t('DEPARTS')} · ${t('IN')} ${hm(demoSt.departAtMs - now).toUpperCase()}`
    : !dayOf
    ? `${t('DEPARTS')}${when}`
    : stage === 'before'
      ? `${t('DEPARTS')} · ${t('IN')} ${hm((depMs ?? 0) - now).toUpperCase()}`
      : stage === 'air'
        ? `${t('IN THE AIR')} · ${t('LANDS IN')}`
        : t('LANDED');
  return (
    <PressableBounce scaleTo={0.97} wrapStyle={{ marginBottom, flex: fill ? 1 : undefined }}
      onPress={() => {
        lightImpact();
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}. ${[leg.carrier, leg.fromCode && leg.toCode ? `${leg.fromCode} to ${leg.toCode}` : null].filter(Boolean).join(', ')}. ${t('Trip score')} ${tripScore ?? ''} percent`}
      android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
      style={{ backgroundColor: '#000000', borderRadius: Platform.OS === 'android' ? 28 : 32, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, gap: 12, flex: fill ? 1 : undefined }}
    >
      {/* row 1, as in the island: photo ring · flight + route · city over the landing flaps */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {hideRing ? null : (
          // the destination in its ring, as in the island (left out when a big photo of the same hotel is right there)
          <View style={{ width: ring, height: ring, borderRadius: ring / 2, borderWidth: 3, borderColor: '#E8501A', padding: 2 }}>
            <View style={{ flex: 1, borderRadius: ring / 2, overflow: 'hidden', backgroundColor: '#2A221D' }}>
              {photo ? <ExpoImage source={resolveHotelPhotoSource(photo.id, photo.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: '#FFB547', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }} numberOfLines={1}>
            {/* as in the island: the flight code (and DEMO); how long until it goes sits by DEPARTS below */}
            {(leg.carrier ? [leg.carrier, demo ? t('DEMO') : null] : [label]).filter(Boolean).join(' · ')}
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {leg.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : trip.name}
          </Text>
        </View>
        {landLocal ? (
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text style={{ color: '#C9BFB3', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }} numberOfLines={1}>
              {city}
            </Text>
            <Tiles text={landLocal} big={false} mid={!compact} />
          </View>
        ) : null}
      </View>
      {/* row 2: departs (local) · at home, same label-over-value as the island */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        {/* this side gives way (shrinks its text) so AT HOME never runs off the card (Oliver 19 Dec, "Welcome to Warsaw") */}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: dayOf ? '#FFB547' : '#C9BFB3', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>{departLabel}</Text>
          {stage === 'before' ? (
            <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
              {newDepart || leg.departTime || '--:--'}
              {newDepart && leg.departTime ? <Text style={{ color: '#8A7F75', fontSize: 15, textDecorationLine: 'line-through' }}>  {leg.departTime}</Text> : null}
            </Text>
          ) : (
            <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {stage === 'air' ? hm((arrMs ?? 0) - now) : `${t('Welcome to')} ${lt.arrivePlace || leg.toCode || ''}`}
            </Text>
          )}
        </View>
        {homeTime ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: '#C9BFB3', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>{t('AT HOME')}</Text>
            <Text style={{ color: '#FFB38F', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{homeTime}</Text>
            {homeNow ? <Text style={{ color: '#C9BFB3', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{t('now {time}', { time: homeNow })}</Text> : null}
          </View>
        ) : homeNow ? (
          // landing at home (Warsaw to London): the time there now, as the phone may still be on the other clock
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: '#C9BFB3', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>{t('AT HOME')}</Text>
            <Text style={{ color: '#FFB38F', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{homeNow}</Text>
          </View>
        ) : sameZone && lt.durationLabel && stage === 'before' ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: '#C9BFB3', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>{t('FLIGHT')}</Text>
            <Text style={{ color: '#FFB38F', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{lt.durationLabel}</Text>
          </View>
        ) : null}
      </View>
      {/* flight day: terminal, gate, seat and live status as tiles, like the Live Activity (Oliver 11 Dec) */}
      {tiles.length ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {tiles.map((x) => (
            <View key={x.k} style={{ flex: 1, minWidth: 0, backgroundColor: '#1C1916', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10 }}>
              <Text style={{ color: '#C9BFB3', fontSize: 10.5, fontWeight: '900', letterSpacing: 0.7 }} numberOfLines={1}>{x.k}</Text>
              <Text style={{ color: x.color || '#FFFFFF', fontSize: 19, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{x.v}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {/* row 3: the trip and its score, like the hotel line under the island, and Share (Oliver 11 Dec) */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text numberOfLines={2} style={{ flex: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>{trip.name}  </Text>
          {tripScore != null ? <Text style={{ color: '#FF8B5E', fontSize: 14, fontWeight: '900' }}>{tripScore}%</Text> : null}
          {/* the STAYODDS label goes at bigger text sizes, so the trip name and score fit (Oliver 21 Dec, his mum's Pixel) */}
          {tripScore != null && PixelRatio.getFontScale() <= 1.1 ? <Text style={{ color: '#C9BFB3', fontSize: 11, fontWeight: '900', letterSpacing: 0.6 }}> STAYODDS</Text> : null}
        </Text>
        <FlightsChip />
        <ShareFlightChip leg={leg} stayHotel={photo ?? null} demo={demo} />
      </View>
    </PressableBounce>
  );
}

type TopProps = {
  videos?: VideoItem[];
  hotels: Hotel[];
  detailedHotels: Hotel[];
  trips: TripCollection[];
  topPicks: Hotel[];
  onOpenHotel: (h: Hotel) => void;
  onOpenTrips: () => void;
};

/** iPhone Home top: near-you squares, Score of the Day, then the trip box with its map and flight. */
export function PhoneHomeTop({ hotels, detailedHotels, trips, topPicks, onOpenHotel, onOpenTrips, rows = 1, videos = [], scoutTile }: TopProps & { rows?: number; /** Rate Scout half tile, beside Score of the Day (Oliver 9 Dec) */ scoutTile?: React.ReactNode }) {
  const { colors } = useThemeColors();
  const firstTrip = useTripList(hotels, trips)[0];
  const flights = useTripFlights(trips);
  const foldFlight = firstTrip ? flights.byTrip[firstTrip.id] : undefined;
  if (rows > 1) {
    // folded Duo: one row of near-you squares, then two big photo tiles side by side
    return (
      <View>
        <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={3} columns={3} fillWith={topPicks} />
        {firstTrip && foldFlight ? (
          // a trip with a flight: Score of the Day across, then the flight card (as in the Live Activity)
          <>
            <View style={{ flexDirection: 'row', marginTop: 16, marginBottom: 14 }}>
              <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={220} />
            </View>
            <FlightIslandCard hotels={hotels} trip={firstTrip} next={foldFlight} onOpen={onOpenTrips} compact />
          </>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 16 }}>
            <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={270} />
            <TripPhotoTile hotels={hotels} trips={trips} tripId={firstTrip?.id} onOpenTrips={onOpenTrips} height={270} showFlight />
          </View>
        )}
        {/* our two newest films, up here rather than at the bottom of the page */}
        <View style={{ marginBottom: 6 }}>
          <LatestFilms hotels={hotels} videos={videos} height={170} small titleColor={colors.inkPrimary} />
        </View>
      </View>
    );
  }
  return (
    <View>
      <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={3 * rows} columns={3} fillWith={topPicks} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 14 }}>
        <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={rows > 1 ? 200 : 210} />
        {scoutTile}
      </View>
      <TripBox hotels={hotels} trips={trips} onOpen={onOpenTrips} compact={rows > 1} />
    </View>
  );
}

/**
 * The unfolded Duo (and Android foldables).
 * book: the trip on the map + next flight on the left page, scores on the right page.
 * half: half-open laptop pose or upright: the map fills the top with the trip box on it; near-you squares and
 * Score of the Day below.
 */
export function DuoHomeTop({ hotels, detailedHotels, trips, topPicks, onOpenHotel, onOpenTrips, mode, gap, screenH, videos = [] }: TopProps & {
  mode: 'book' | 'half';
  gap: number;
  screenH: number;
}) {
  const { colors } = useThemeColors();
  // the map shows the same trip as the flight card (the trip with the next flight)
  const firstTrip = useTripList(hotels, trips)[0];
  const bookFlight = useNextFlight(trips);
  const bookTrip = bookFlight ? trips.find((tr) => tr.id === bookFlight.tripId) : undefined;
  // equal halves, not split at the fold: the map and Score of the Day read as a matched pair (Oliver 21 Dec, Pixel Fold)
  const cols = useFoldColumns(Math.max(16, gap), false);
  if (mode === 'book') {
    // the map and Score of the Day sit side by side at exactly the same height (Oliver: always the same size)
    const mapH = Math.max(280, Math.round(screenH * 0.4));
    // Rail clearance now lives in TripHome's body padding (duoRailPad), so these rows end at the same right edge as
    // every row below them (Oliver 12 Dec: the top two rows stopped short of the full width, the rows below didn't).
    return (
      // both halves end level: the flight card grows on the left page, our newest films fill the right page
      <View ref={cols.ref} onLayout={cols.onLayout} style={{ flexDirection: 'row', gap: Math.max(16, gap), marginTop: 14, marginBottom: 18, alignItems: 'stretch' }}>
        {/* equal halves whatever is inside (flexBasis 0): the right one took its content's width and ran under the rail */}
        <View style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: 12 }, cols.left ? { width: cols.left, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' as const } : null]}>
          <View style={{ flexDirection: 'row' }}>
            <TripMapTile hotels={hotels} trips={trips} tripId={firstTrip?.id} height={mapH} onOpen={onOpenTrips} flex={1} hotelCards />
          </View>
          {bookTrip && bookFlight ? (
            <>
              <FlightIslandCard hotels={hotels} trip={bookTrip} next={bookFlight} onOpen={onOpenTrips} hideRing marginBottom={0} />
              <CheckInCard hotels={hotels} trips={trips} tripId={bookTrip.id} onOpen={onOpenTrips} fill marginBottom={0} />
            </>
          ) : (
            <NextFlightCard hotels={hotels} trips={trips} onOpen={onOpenTrips} fill />
          )}
        </View>
        <View style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }, cols.right ? { width: cols.right, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' as const } : null]}>
          <View style={{ flexDirection: 'row' }}>
            <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={mapH} />
          </View>
          <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={3} columns={3} fillWith={topPicks} />
          {videos.some((v) => !v.isShort) ? (
            <View style={{ flex: 1, marginTop: 14 }}>
              <LatestFilms hotels={hotels} videos={videos} height={150} fill small titleColor={colors.inkPrimary} />
            </View>
          ) : null}
        </View>
      </View>
    );
  }
  const mapH = Math.max(290, Math.round(screenH * 0.4));
  return (
    <View style={{ marginBottom: 18 }}>
      <View style={{ flexDirection: 'row' }}>
        <TripMapTile hotels={hotels} trips={trips} tripId={firstTrip?.id} height={mapH} onOpen={onOpenTrips} flex={1} glance>
          <View style={{ position: 'absolute', left: 10, right: 10, bottom: -6 }}>
            <TripBox hotels={hotels} trips={trips} onOpen={onOpenTrips} compact />
          </View>
        </TripMapTile>
      </View>
      <View style={{ flexDirection: 'row', gap: Math.max(12, gap), marginTop: 6, alignItems: 'flex-start' }}>
        <View style={{ flex: 1.6 }}>
          <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={6} columns={3} fillWith={topPicks} />
        </View>
        <View style={{ flex: 1, flexDirection: 'row', marginTop: 14 }}>
          <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={330} />
        </View>
      </View>
      <View style={{ marginTop: 10 }}>
        <LatestFilms hotels={hotels} videos={videos} height={190} small titleColor={colors.inkPrimary} />
      </View>
    </View>
  );
}

/** "YOUR NEXT TRIP · Iceland 89%" on the big map (iPad). */
function TripNameChip({ hotels, trips }: { hotels: Hotel[]; trips: TripCollection[] }) {
  const { trip } = useNextHotel(hotels, trips);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  if (!trip) return null;
  const sc = trip.hotelIds
    .map((id) => byId.get(id))
    .filter((h): h is Hotel => Boolean(h))
    .map((h) => computeStayOdds(h).greatStayOdds)
    .filter((x): x is number => typeof x === 'number');
  const score = sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 14, backgroundColor: 'rgba(20,16,13,0.88)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9 }}>
      <Text style={{ color: '#FFB38F', fontSize: 11, fontWeight: '900', letterSpacing: 1.2 }}>{t('YOUR NEXT TRIP')}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '900' }}>{trip.name}</Text>
        {score != null ? <Text style={{ color: '#FF8B5E', fontSize: 20, fontWeight: '900' }}>{score}%</Text> : null}
      </View>
    </View>
  );
}
