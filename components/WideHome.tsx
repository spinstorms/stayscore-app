import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { isDemoLeg } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { computeStayOdds } from '../lib/scoring';
import type { TripCollection } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import type { TransportLeg } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { NearbyTopCard } from './NearbyTopCard';
import { SotdPhotoTile, TripPhotoTile, useHomeTrip } from './ScoreOfTheDay';
import { TripRouteMap } from './TripRouteMap';

type NextFlight = { leg: TransportLeg; tripId: string; at: number; demo: boolean };

/** The soonest flight still to come across every trip (from the trip planner's saved legs). */
function useNextFlight(trips: TripCollection[]): NextFlight | null {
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
export function NextFlightCard({ hotels, trips, onOpen }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void }) {
  const next = useNextFlight(trips);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const trip = next ? trips.find((tr) => tr.id === next.tripId) : undefined;
  const scores = (trip?.hotelIds ?? [])
    .map((id) => byId.get(id))
    .filter((h): h is Hotel => Boolean(h))
    .map((h) => computeStayOdds(h).greatStayOdds)
    .filter((x): x is number => typeof x === 'number');
  const tripScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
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
      style={{ backgroundColor: Platform.OS === 'android' ? '#2A211C' : '#141210', borderRadius: Platform.OS === 'android' ? 28 : 22, padding: 16 }}
    >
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
function TripMapTile({ hotels, trips, height, onOpen }: { hotels: Hotel[]; trips: TripCollection[]; height: number; onOpen: () => void }) {
  const { stops, tripScore } = useHomeTrip(hotels, trips, 0);
  const geo = stops.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng));
  const { isDark } = useThemeColors();
  if (geo.length < 1) return null;
  return (
    <View style={{ flex: 1.55, height, borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: isDark ? '#0B0D12' : '#0B0D12' }}>
      <TripRouteMap
        stops={geo}
        totalNights={0}
        estimatedTotal={null}
        avgOdds={tripScore}
        height={height}
        bottomInset={12}
        onOpenFullMap={onOpen}
        onSelectStop={onOpen}
      />
    </View>
  );
}

/**
 * iPad Home top (version P4): the live trip map beside Score of the Day, then Best near you beside your next flight
 * and your other trip. Landscape uses two columns of tiles; portrait puts the map full width on top.
 */
export function WideHomeTop({ hotels, detailedHotels, trips, onOpenHotel, onOpenTrips, landscape }: {
  hotels: Hotel[];
  detailedHotels: Hotel[];
  trips: TripCollection[];
  onOpenHotel: (h: Hotel) => void;
  onOpenTrips: () => void;
  landscape: boolean;
}) {
  const hasOther = trips.filter((tr) => tr.hotelIds.length > 0).length > 1;
  if (landscape) {
    return (
      <View style={{ gap: 16, marginBottom: 18 }}>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <TripMapTile hotels={hotels} trips={trips} height={380} onOpen={onOpenTrips} />
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={380} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} />
          </View>
          <View style={{ flex: 1, gap: 12 }}>
            <NextFlightCard hotels={hotels} trips={trips} onOpen={onOpenTrips} />
            {hasOther ? (
              <View style={{ flexDirection: 'row' }}>
                <TripPhotoTile hotels={hotels} trips={trips} onOpenTrips={onOpenTrips} height={210} skip={1} label={t('YOUR OTHER TRIP')} />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={{ gap: 16, marginBottom: 18 }}>
      <View style={{ flexDirection: 'row' }}>
        <TripMapTile hotels={hotels} trips={trips} height={420} onOpen={onOpenTrips} />
      </View>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <SotdPhotoTile hotels={hotels} onOpenHotel={onOpenHotel} height={340} />
        {hasOther ? (
          <TripPhotoTile hotels={hotels} trips={trips} onOpenTrips={onOpenTrips} height={340} skip={1} label={t('YOUR OTHER TRIP')} />
        ) : (
          <TripPhotoTile hotels={hotels} trips={trips} onOpenTrips={onOpenTrips} height={340} />
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
        <View style={{ flex: 1.3 }}>
          <NearbyTopCard hotels={detailedHotels} onOpen={onOpenHotel} />
        </View>
        <View style={{ flex: 1 }}>
          <NextFlightCard hotels={hotels} trips={trips} onOpen={onOpenTrips} />
        </View>
      </View>
    </View>
  );
}
