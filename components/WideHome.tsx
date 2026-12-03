import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Image as ExpoImage } from 'expo-image';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { isDemoLeg } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { computeStayOdds } from '../lib/scoring';
import type { TripCollection } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import type { TransportLeg } from '../lib/tripExport';
import type { Hotel, VideoItem } from '../lib/types';
import { openExternalUrl } from '../lib/api';
import { fmtNum } from '../lib/format';
import { NearbyTopCard } from './NearbyTopCard';
import { SotdPhotoTile, TripPhotoTile, useHomeTrip } from './ScoreOfTheDay';
import { TripRouteMap } from './TripRouteMap';

type NextFlight = { leg: TransportLeg; tripId: string; at: number; demo: boolean };

/** The soonest flight still to come across every trip (from the trip planner's saved legs). */
export function useNextFlight(trips: TripCollection[]): NextFlight | null {
  const [next, setNext] = useState<NextFlight | null>(null);
  const ids = trips.map((tr) => tr.id).join('|');
  useEffect(() => {
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const meta = raw ? JSON.parse(raw) : {};
        const now = Date.now();
        let best: NextFlight | null = null;
        for (const tr of trips) {
          const m = meta?.[tr.id];
          if (!m) continue;
          const legs: TransportLeg[] = [m.arrivalLeg, ...Object.values(m.legsByPair || {}), m.departureLeg].filter(Boolean) as TransportLeg[];
          for (const leg of legs) {
            if (leg.mode !== 'flight' || !leg.date) continue;
            const at = new Date(`${leg.date}T${leg.departTime || '12:00'}:00`).getTime();
            if (!Number.isFinite(at) || at < now) continue;
            const demo = isDemoLeg(leg);
            // a real flight always beats the example trip's
            if (!best || (best.demo && !demo) || (best.demo === demo && at < best.at)) best = { leg, tripId: tr.id, at, demo };
          }
        }
        setNext(best);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  return next;
}

/** Dark card: next flight's departure time, route and landing, then the trip it belongs to with its score. */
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
  // the hotel you're flying to (the trip's first stop) as the card's picture
  const cover = trip ? trip.hotelIds.map((id) => byId.get(id)).find((h): h is Hotel => Boolean(h)) : undefined;
  const days = next ? Math.floor((new Date(next.leg.date + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000) : null;
  const when = days == null ? '' : days <= 0 ? t('TODAY') : days === 1 ? t('TOMORROW') : `${t('IN')} ${days} ${t('DAYS')}`;
  return (
    <Pressable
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
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {[0.45, 0.35, 0.4, 0.6, 0.78, 0.88, 0.92].map((o, i) => (
              <View key={i} style={{ flex: 1, backgroundColor: `rgba(12,10,8,${o})` }} />
            ))}
          </View>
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
          <Text style={{ color: '#C9BFB3', fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
            {[next.leg.carrier, next.leg.fromCode && next.leg.toCode ? `${next.leg.fromCode} → ${next.leg.toCode}` : null, next.leg.arriveTime ? `${t('lands')} ${next.leg.arriveTime}` : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {trip ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderTopWidth: 1, borderTopColor: '#3A332D', marginTop: 12, paddingTop: 10 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800', flex: 1 }} numberOfLines={1}>
                {trip.name}
              </Text>
              {tripScore != null ? <Text style={{ color: '#FF8B5E', fontSize: 20, fontWeight: '900' }}>{tripScore}%</Text> : null}
            </View>
          ) : null}
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name="airplane" size={22} color="#FF8B5E" />
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{t('No flights yet')}</Text>
            <Text style={{ color: '#C9BFB3', fontSize: 12.5, marginTop: 2 }}>{t('Add a flight to a trip to see the countdown here.')}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** The trip on the map, as a big rounded tile (iPad Home). */
export function TripMapTile({ hotels, trips, height, onOpen, flex = 1.55, children, glance = false }: { hotels: Hotel[]; trips: TripCollection[]; height: number; onOpen: () => void; flex?: number; children?: React.ReactNode; glance?: boolean }) {
  const { stops, tripScore } = useHomeTrip(hotels, trips, 0);
  const geo = stops.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng));
  const { isDark } = useThemeColors();
  if (geo.length < 1) return null;
  return (
    <View style={{ flex, height, borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: isDark ? '#0B0D12' : '#0B0D12' }}>
      <TripRouteMap
        stops={geo}
        totalNights={0}
        estimatedTotal={null}
        avgOdds={tripScore}
        height={height}
        bottomInset={12}
        glance={glance}
        satellite
        onOpenFullMap={onOpen}
        onSelectStop={onOpen}
      />
      {children}
    </View>
  );
}

/** The hotel you check into next: the first stop of the trip with the next flight (or your first trip). */
function useNextHotel(hotels: Hotel[], trips: TripCollection[]) {
  const next = useNextFlight(trips);
  const home = useHomeTrip(hotels, trips, 0);
  const [meta, setMeta] = useState<{ start?: string; nights?: number } | null>(null);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const trip = (next ? trips.find((tr) => tr.id === next.tripId) : undefined) ?? home.trip;
  const hotel = trip ? trip.hotelIds.map((id) => byId.get(id)).find((h): h is Hotel => Boolean(h)) : undefined;
  const tripId = trip?.id;
  const hotelId = hotel?.id;
  useEffect(() => {
    if (!tripId) return;
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const m = raw ? JSON.parse(raw)?.[tripId] : null;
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
    <Pressable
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
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {[0.25, 0.1, 0.2, 0.5, 0.78].map((o, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: `rgba(12,10,8,${o})` }} />
        ))}
      </View>
      {odds != null ? (
        <View style={{ position: 'absolute', right: 10, top: 10, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }}>{odds}%</Text>
        </View>
      ) : null}
      <View style={{ padding: 12 }}>
        <Text style={{ color: '#FFB38F', fontSize: 10, fontWeight: '900', letterSpacing: 1 }}>{t('CHECKING IN')}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }} numberOfLines={1}>
          {hotel.name}
        </Text>
        <Text style={{ color: '#E5DED6', fontSize: 11.5, fontWeight: '600' }} numberOfLines={1}>
          {[d, `${nights} ${nights === 1 ? t('night') : t('nights')}`].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * "Your next trip" panel (iPad): its own warm colour so it reads as one block, solid behind the text so it's
 * easy to read. The next flight (big departure time, route, landing), the hotel you check into (photo, score,
 * date, nights), a small satellite map of the trip and one tap to the trip planner.
 */
export function NextTripPanel({ hotels, trips, onOpen, horizontal = false, compact = false }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void; horizontal?: boolean; compact?: boolean }) {
  const next = useNextFlight(trips);
  const { trip, hotel, start, nights } = useNextHotel(hotels, trips);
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

  const flightBlock = next ? (
    <Pressable onPress={onOpen} accessibilityRole="button" style={{ backgroundColor: INNER, borderRadius: 18, padding: 14, flex: horizontal ? 1 : undefined }}>
      <Text style={{ color: '#FFB38F', fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>
        {next.demo ? t('EXAMPLE FLIGHT') : t('NEXT FLIGHT')} · {when}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
        <View>
          <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{next.leg.departTime || '--:--'}</Text>
          <Text style={{ color: '#FFB38F', fontSize: 13, fontWeight: '900' }}>{next.leg.fromCode || ''}</Text>
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: '#E5DED6', fontSize: 11, fontWeight: '800' }} numberOfLines={1}>
            {next.leg.carrier || ''}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', marginTop: 2 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FF8B5E' }} />
            <View style={{ flex: 1, height: 2, backgroundColor: 'rgba(255,255,255,0.25)' }} />
            <Ionicons name="airplane" size={16} color="#FF8B5E" />
            <View style={{ flex: 1, height: 2, backgroundColor: 'rgba(255,255,255,0.25)' }} />
            <View style={{ width: 7, height: 7, borderRadius: 4, borderWidth: 2, borderColor: '#FFFFFF' }} />
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{next.leg.arriveTime || '--:--'}</Text>
          <Text style={{ color: '#FFB38F', fontSize: 13, fontWeight: '900' }}>{next.leg.toCode || ''}</Text>
        </View>
      </View>
    </Pressable>
  ) : null;

  const hotelBlock = hotel ? (
    <Pressable onPress={onOpen} accessibilityRole="button" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: INNER, borderRadius: 18, padding: 10, flex: horizontal ? 1 : undefined }}>
      <View style={{ width: 70, height: 70, borderRadius: 14, overflow: 'hidden', backgroundColor: '#1D1916' }}>
        <ExpoImage source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: '#FFB38F', fontSize: 10.5, fontWeight: '900', letterSpacing: 1 }}>{t('CHECKING IN')}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 15.5, fontWeight: '900' }} numberOfLines={2}>
          {hotel.name}
        </Text>
        <Text style={{ color: '#D9D0C5', fontSize: 12.5, fontWeight: '600' }} numberOfLines={1}>
          {[d, `${nights} ${nights === 1 ? t('night') : t('nights')}`].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {odds != null ? <Text style={{ color: '#FF8B5E', fontSize: 22, fontWeight: '900' }}>{odds}%</Text> : null}
    </Pressable>
  ) : null;

  const mapAndButton = (
    <View style={{ gap: 10, flex: horizontal ? 1 : undefined }}>
      <View style={{ flexDirection: 'row' }}>
        <TripMapTile hotels={hotels} trips={trips} height={horizontal ? 104 : 130} onOpen={onOpen} flex={1} glance />
      </View>
      <Pressable
        onPress={() => {
          lightImpact();
          onOpen();
        }}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#E8501A', borderRadius: Platform.OS === 'android' ? 24 : 16, paddingVertical: 12 }}
      >
        <Ionicons name="globe-outline" size={17} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>{t('Open trip planner')}</Text>
      </Pressable>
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
      {horizontal ? (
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
            <Pressable
              onPress={() => {
                lightImpact();
                onOpen();
              }}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#E8501A', borderRadius: Platform.OS === 'android' ? 24 : 16, paddingVertical: 12 }}
            >
              <Ionicons name="globe-outline" size={17} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>{t('Open trip planner')}</Text>
            </Pressable>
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
export function LatestFilms({ hotels, videos, height = 240 }: { hotels: Hotel[]; videos: VideoItem[]; height?: number }) {
  const films = videos.filter((v) => !v.isShort).slice(0, 2);
  if (!films.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="logo-youtube" size={18} color="#DC2626" />
        <Text style={{ color: '#F4EDE3', fontSize: 20, fontWeight: '800', flex: 1 }}>{t('Our latest films')}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        {films.map((v, i) => (
          <Pressable
            key={v.id}
            onPress={() => {
              lightImpact();
              openExternalUrl(v.url);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${t('Watch')}: ${v.title}`}
            style={{ flex: 1, height, borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: '#1D1916', justifyContent: 'flex-end' }}
          >
            <ExpoImage source={filmPhoto(v, hotels)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              {[0.35, 0.1, 0.05, 0.2, 0.55, 0.8].map((o, k) => (
                <View key={k} style={{ flex: 1, backgroundColor: `rgba(12,10,8,${o})` }} />
              ))}
            </View>
            <View style={{ position: 'absolute', left: 16, top: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#DC2626', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Ionicons name="play" size={12} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.6 }}>{i === 0 ? t('NEW FILM') : t('FILMED STAY')}</Text>
            </View>
            <View style={{ padding: 16 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '900' }} numberOfLines={2}>
                {v.title}
              </Text>
              {v.viewsText || v.views ? (
                <Text style={{ color: '#E5DED6', fontSize: 12.5, fontWeight: '700', marginTop: 3 }}>{v.viewsText || `${fmtNum(v.views || 0)} ${t('views')}`}</Text>
              ) : null}
            </View>
          </Pressable>
        ))}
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
  const mapH = landscape ? 440 : 460;
  return (
    <View style={{ gap: 22, marginTop: 8, marginBottom: 22 }}>
      {/* the trip map, full width, with the flyover and the flight + hotel on it */}
      <View style={{ flexDirection: 'row' }}>
        <TripMapTile hotels={hotels} trips={trips} height={mapH} onOpen={onOpenTrips} flex={1}>
          <View style={{ position: 'absolute', right: 14, top: 64, width: landscape ? 440 : 400 }} pointerEvents="box-none">
            <NextTripPanel hotels={hotels} trips={trips} onOpen={onOpenTrips} compact />
          </View>
        </TripMapTile>
      </View>
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'stretch' }}>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={landscape ? 545 : 470} />
        </View>
        <View style={{ flex: 1 }}>
          <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={6} columns={3} fillWith={topPicks} />
        </View>
      </View>
      <LatestFilms hotels={hotels} videos={videos} height={landscape ? 260 : 230} />
    </View>
  );
}

/**
 * One dark box for phones and the Duo: the trip's map on the left, then the trip and its score, the next flight
 * (time, route, landing) and small photos of the stops with their scores. Tapping opens the trip planner.
 */
export function TripBox({ hotels, trips, onOpen, compact = false }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void; compact?: boolean }) {
  const next = useNextFlight(trips);
  const skipIdx = 0;
  const home = useHomeTrip(hotels, trips, skipIdx);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const flightTrip = next ? trips.find((tr) => tr.id === next.tripId) : undefined;
  const trip = flightTrip ?? home.trip;
  if (!trip) return null;
  const stops = trip.hotelIds.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h));
  const scoreOf = (h: Hotel) => computeStayOdds(h).greatStayOdds;
  const sc = stops.map(scoreOf).filter((x): x is number => typeof x === 'number');
  const tripScore = sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : null;
  const geo = stops.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng));
  const start = next && next.tripId === trip.id ? next.leg.date : undefined;
  const days = start ? Math.floor((new Date(start + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000) : home.trip?.id === trip.id ? home.days : null;
  const when = days == null ? '' : days <= 0 ? ` · ${t('TODAY')}` : ` · ${days} ${days === 1 ? t('DAY') : t('DAYS')}`;
  const label = trip.id === 'trip_showcase_asia_maldives' ? t('EXAMPLE TRIP') : t('YOUR TRIP');
  const mapW = compact ? 96 : 112;
  const thumbH = compact ? 38 : 46;
  return (
    <Pressable
      onPress={() => {
        lightImpact();
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}. ${t('Trip score')} ${tripScore ?? ''} percent`}
      android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
      style={{ flexDirection: 'row', gap: 10, backgroundColor: Platform.OS === 'android' ? '#2A211C' : '#141210', borderRadius: Platform.OS === 'android' ? 28 : 20, padding: 8, marginBottom: 16 }}
    >
      <View style={{ width: mapW, borderRadius: 14, overflow: 'hidden', backgroundColor: '#0B0D12', minHeight: compact ? 120 : 136 }} pointerEvents="none">
        {geo.length ? (
          // Apple Maps won't zoom out far enough on a ~100pt map, so the outer stops got cut off: draw a full-size
          // map and shrink it ~4x, centred, so the whole route fits (pins read as small dots)
          <View
            style={{ position: 'absolute', left: '50%', top: '50%', width: mapW * 3.8, height: 684, marginLeft: -mapW * 1.9, marginTop: -342, transform: [{ scale: 1 / 3.8 }] }}
          >
            <TripRouteMap stops={geo} totalNights={0} estimatedTotal={null} avgOdds={tripScore} height={684} glance />
          </View>
        ) : null}
        <View style={{ position: 'absolute', left: 6, top: 6, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' }}>{t('MAP')}</Text>
        </View>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 6, paddingVertical: 2, paddingRight: 4, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: '#FFB38F', fontSize: 10, fontWeight: '900', letterSpacing: 1 }} numberOfLines={1}>
              {label}
              {when}
            </Text>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900' }} numberOfLines={1}>
              {trip.name}
            </Text>
          </View>
          {tripScore != null ? <Text style={{ color: '#FF8B5E', fontSize: 26, fontWeight: '900' }}>{tripScore}%</Text> : null}
        </View>
        {next && next.tripId === trip.id ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#2A221D', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 5 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '900', letterSpacing: 1, fontVariant: ['tabular-nums'] }}>{next.leg.departTime || '--:--'}</Text>
            <Text style={{ color: '#C9BFB3', fontSize: 11, flex: 1 }} numberOfLines={1}>
              {[next.leg.carrier, next.leg.fromCode && next.leg.toCode ? `${next.leg.fromCode} → ${next.leg.toCode}` : null, next.leg.arriveTime ? `${t('lands')} ${next.leg.arriveTime}` : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        ) : stops.length ? (
          // no flight yet: the route instead, so the box has no empty black gap under the title
          <Text style={{ color: '#C9BFB3', fontSize: 11.5, fontWeight: '600' }} numberOfLines={2}>
            {`${stops.length} ${t('stops')} · ${stops.map((h) => (h.location || h.name).split(',')[0]).join(' → ')}`}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {stops.slice(0, compact ? 3 : 4).map((h) => (
            <View key={h.id} style={{ flex: 1, height: thumbH, borderRadius: 9, overflow: 'hidden', backgroundColor: '#2A221D' }}>
              <ExpoImage source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12,10,8,0.25)' }]} />
              <Text style={{ position: 'absolute', left: 4, bottom: 2, color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>{scoreOf(h) != null ? `${scoreOf(h)}%` : ''}</Text>
            </View>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

type TopProps = {
  hotels: Hotel[];
  detailedHotels: Hotel[];
  trips: TripCollection[];
  topPicks: Hotel[];
  onOpenHotel: (h: Hotel) => void;
  onOpenTrips: () => void;
};

/** iPhone Home top: near-you squares, Score of the Day, then the trip box with its map and flight. */
export function PhoneHomeTop({ hotels, detailedHotels, trips, topPicks, onOpenHotel, onOpenTrips, rows = 1 }: TopProps & { rows?: number }) {
  if (rows > 1) {
    // folded Duo: one row of near-you squares, then two big photo tiles side by side
    return (
      <View>
        <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={3} columns={3} fillWith={topPicks} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 16 }}>
          <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={270} />
          <TripPhotoTile hotels={hotels} trips={trips} onOpenTrips={onOpenTrips} height={270} showFlight />
        </View>
      </View>
    );
  }
  return (
    <View>
      <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={3 * rows} columns={3} fillWith={topPicks} />
      <View style={{ flexDirection: 'row', marginTop: 16, marginBottom: 14 }}>
        <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={rows > 1 ? 200 : 210} />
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
export function DuoHomeTop({ hotels, detailedHotels, trips, topPicks, onOpenHotel, onOpenTrips, mode, gap, screenH }: TopProps & {
  mode: 'book' | 'half';
  gap: number;
  screenH: number;
}) {
  if (mode === 'book') {
    const mapH = Math.max(300, Math.round(screenH * 0.5));
    return (
      // both halves end level: the flight card (on the destination photo) grows to fill the left page
      <View style={{ flexDirection: 'row', gap: Math.max(16, gap), marginTop: 14, marginBottom: 18, alignItems: 'stretch' }}>
        <View style={{ flex: 1, gap: 12 }}>
          <View style={{ flexDirection: 'row' }}>
            <TripMapTile hotels={hotels} trips={trips} height={mapH} onOpen={onOpenTrips} flex={1} />
          </View>
          <NextFlightCard hotels={hotels} trips={trips} onOpen={onOpenTrips} fill />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row' }}>
            <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={Math.max(240, Math.round(screenH * 0.36))} />
          </View>
          <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} squares={3} columns={3} fillWith={topPicks} />
        </View>
      </View>
    );
  }
  const mapH = Math.max(320, Math.round(screenH * 0.46));
  return (
    <View style={{ marginBottom: 18 }}>
      <View style={{ flexDirection: 'row' }}>
        <TripMapTile hotels={hotels} trips={trips} height={mapH} onOpen={onOpenTrips} flex={1} glance>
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
      <Text style={{ color: '#FFB38F', fontSize: 10.5, fontWeight: '900', letterSpacing: 1.2 }}>{t('YOUR NEXT TRIP')}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '900' }}>{trip.name}</Text>
        {score != null ? <Text style={{ color: '#FF8B5E', fontSize: 20, fontWeight: '900' }}>{score}%</Text> : null}
      </View>
    </View>
  );
}
