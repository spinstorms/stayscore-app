import { landsLateBy } from '../lib/lateColour';
import { calendarDaysUntil, inTime, upper } from '../lib/countdown';
import { plannedStart } from '../lib/pastTrips';
import { ScorePlate } from './GapChip';
import { tripLeaves } from '../lib/pastTrips';
import { isPastTrip } from '../lib/tripOver';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../lib/SystemIcon';
import { SmoothShade } from './SmoothShade';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Image as ExpoImage } from './SafeImage';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { PressableBounce } from './Motion';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { demoFlightState, isDemoLeg, onDemoLiveChange, readTripMeta, type DemoFlightState } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { DemoTripRibbon } from './DemoTripRibbon';
import { SHOWCASE_ID } from '../lib/demoTrip';
import { computeStayOdds } from '../lib/scoring';
import type { TripCollection } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { allTripLegs, flightLegKey, legFlights, orderedStopIds, type TransportLeg } from '../lib/tripExport';
import { widgetName } from '../lib/widgetName';
import type { Hotel, VideoItem } from '../lib/types';
import { awayFromHome, legTimes, useHomeNow, useHomeTimeZone } from '../lib/homeTime';
import { applyLiveTimes, cachedLiveFlight, useLiveFlight, legEnds } from '../lib/flightStatus';
import { legOnlyDue } from '../lib/planePosition';
import { FlightShareCardModal } from './FlightShareCardModal';
import { Tiles } from './FlipClock';
import { BrandPlate } from './BrandPlate';
import { useHomeTrip } from './ScoreOfTheDay';
import { TripRouteMap } from './TripRouteMap';
import { aircraftName } from '../lib/aircraft';
import { airportByCode, airportCountry } from '../lib/airports';
import { airportTown, tripNameFor } from '../lib/legSlots';
import { cityPhoto, countryPhoto } from '../lib/countryPhotos';
import { planePhotos } from '../lib/planePhotos';
import { AirlineBadge } from './AirlineBadge';
import { canMapFlight, FlightMiniMap } from './FlightMiniMap';
import { kmBetween } from '../lib/planeMath';
import { flightNow } from '../lib/flightNow';
import { archivedFlights, onHomeFlights } from '../lib/homeArchive';
import { useFlightHold } from './FlightHold';
import { fmtNum } from '../lib/format';
import { dkTone } from '../lib/appearance';

const GLOBE = require('../assets/images/home-flights.webp') as number;

/** toHotel: the hotel this flight takes you to; none for a flight home */
export type NextFlight = { leg: TransportLeg; tripId: string; at: number; demo: boolean; toHotel?: string };

/** Each trip's next flight still to come (from the trip planner's saved legs), and the soonest overall. */
export function useTripFlights(trips: TripCollection[], /** also the ones archived from Home (Flights' own pages) */ archived = false): { best: NextFlight | null; byTrip: Record<string, NextFlight>; /** how many are still to come or in the air */ coming: number } {
  const [state, setState] = useState<{ best: NextFlight | null; byTrip: Record<string, NextFlight>; coming: number }>({ best: null, byTrip: {}, coming: 0 });
  const ids = trips.map((tr) => tr.id).join('|');
  // read again whenever Home comes back into view: a new install only saves the example trip's flights once the
  // trip planner has opened, and a flight added there should show here straight away
  const [tick, setTick] = useState(0);
  useFocusEffect(useCallback(() => setTick((n) => n + 1), []));
  // archived or deleted with a long press: Home changes at once
  useEffect(() => onHomeFlights(() => setTick((n) => n + 1)), []);
  useEffect(() => {
    Promise.all([AsyncStorage.getItem('stayodds_trip_plan_meta_v2'), archived ? {} : archivedFlights()])
      .then(([raw, away]: [string | null, Record<string, number>]) => {
        const meta: Record<string, any> = readTripMeta(raw);
        const now = Date.now();
        type Timed = NextFlight & { lands: number };
        const all: Timed[] = [];
        const byTrip: Record<string, NextFlight> = {};
        for (const tr of trips) {
          const m = meta?.[tr.id];
          if (!m) continue;
          const legs: TransportLeg[] = allTripLegs(m);
          const same = (a: TransportLeg, b: TransportLeg) => a.carrier === b.carrier && a.date === b.date && a.fromCode === b.fromCode && a.toCode === b.toCode;
          const toHotel = (leg: TransportLeg): string | undefined => {
            if (legFlights(m.arrivalLeg).some((x) => same(x, leg))) return orderedStopIds(tr.hotelIds, m.order)[0]?.split('~r')[0];
            const pair = Object.entries((m.legsByPair ?? {}) as Record<string, TransportLeg>).find(([, l]) => legFlights(l).some((x) => same(x, leg)));
            return pair?.[0].split('__')[1]?.split('~r')[0];
          };
          const times = legs
            .filter((leg) => leg.mode === 'flight' && !!leg.date)
            .map((leg) => {
              // as late as it is now, or a delayed one counted as down while still flying
              const lt = applyLiveTimes(legTimes(leg, 'Europe/London'), cachedLiveFlight(leg.carrier, leg.date, legEnds(leg)));
              const at = lt.depart?.getTime() ?? new Date(`${leg.date}T${leg.departTime || '12:00'}:00`).getTime();
              return { leg, at, lands: lt.arrive?.getTime() ?? at + 4 * 3600000 };
            });
          const mine: Timed[] = [];
          for (const { leg, at, lands } of times) {
            // keep a flight until 3 h after it lands, so the Home card can follow it in the air and after landing
            // (Oliver 11 Dec on BA800: it dropped off at take-off, so the card never showed "in the air")
            if (!Number.isFinite(at) || lands + 3 * 3600000 < now || away[flightLegKey(leg)]) continue;
            mine.push({ leg, tripId: tr.id, at, lands, demo: isDemoLeg(leg), toHotel: toHotel(leg) });
          }
          // once one has landed, the next takes over straight away: at Warsaw the card still said "Welcome to Warsaw" for
          // LO 492 with LO 1285 to board (Oliver 19 Dec)
          const first = flightNow(mine, now);
          if (first) byTrip[tr.id] = first;
          all.push(...mine);
        }
        // a real flight always beats the example trip's
        const real = all.filter((f) => !f.demo);
        const best = flightNow(real.length ? real : all, now);
        setState({ best, byTrip, coming: new Set(real.filter((f) => f.lands > now).map((f) => flightLegKey(f.leg))).size });
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, tick, archived]);
  return state;
}

/** The soonest flight still to come across every trip. */
export function useNextFlight(trips: TripCollection[], archived = false): NextFlight | null {
  return useTripFlights(trips, archived).best;
}

/** Trips with stops, in the order Home pages through them: the soonest first (28 Dec 2026: Japan in 46 days stood before Paris
 *  in three, because only Japan had a flight), then the ones with no dates, the example trip last. The day before a flight its own trip leads. */
export function useTripList(hotels: Hotel[], trips: TripCollection[]): TripCollection[] {
  const { best } = useTripFlights(trips);
  // a trip that is over leaves Home (Oliver, 28 Dec 2026: Norway and Iceland were still on the map)
  const [over, setOver] = useState<Set<string>>(() => new Set());
  const [starts, setStarts] = useState<Record<string, string>>({});
  const [flying, setFlying] = useState<string | undefined>();
  useEffect(() => {
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const m = readTripMeta(raw);
        setOver(new Set(trips.filter((x) => isPastTrip(x, m[x.id])).map((x) => x.id)));
        setStarts(Object.fromEntries(trips.map((x) => [x.id, tripLeaves(m[x.id])])));
        setFlying(best && !best.demo && best.at - Date.now() < 24 * 3600000 ? best.tripId : undefined);
      })
      .catch(() => undefined);
  }, [trips, best]);
  const known = useMemo(() => new Set(hotels.map((h) => h.id)), [hotels]);
  return useMemo(() => {
    const withStops = trips.filter((tr) => tr.hotelIds.some((id) => known.has(id)) && !over.has(tr.id));
    const rank = (tr: TripCollection) => (tr.id === flying ? 0 : tr.id === SHOWCASE_ID ? 3 : starts[tr.id] ? 1 : 2);
    return [...withStops].sort((a, b) => rank(a) - rank(b) || (starts[a.id] || '').localeCompare(starts[b.id] || ''));
  }, [trips, known, starts, flying, over]);
}

/** Dark card: next flight's departure time, route and landing, then the trip it belongs to with its score. */
/**
 * "Share" on the Home flight cards: opens the same flight share card as the trip planner (Trip / Flight / Hotel
 * designs). Oliver 11 Dec: the Home card had no share button.
 */
export function ShareFlightChip({ leg, stayHotel, demo = false }: { leg: TransportLeg; stayHotel?: Hotel | null; demo?: boolean }) {
  const homeZone = useHomeTimeZone();
  const [open, setOpen] = useState(false);
  const lt = legTimes(leg, homeZone);
  const live = useLiveFlight(demo ? undefined : leg.carrier, leg.date, lt.depart ?? undefined, lt.arrive && !lt.estimated ? lt.arrive : undefined, legEnds(leg));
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

/** under a flight: the hotel it takes you to, its logo and its own score; a flight home has only the trip's name */
function FlightHotelLine({ dest, trip }: { dest?: Hotel; trip: string }) {
  const odds = dest ? computeStayOdds(dest).greatStayOdds : null;
  if (!dest) return <Text numberOfLines={2} style={{ flex: 1, color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>{trip}</Text>;
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <BrandPlate brand={dest.brand} hotelId={dest.id} height={14} maxWidth={52} style={{ alignSelf: 'center' }} />
      <Text numberOfLines={2} style={{ flexShrink: 1, color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>{widgetName(dest.name)}</Text>
      {odds != null ? <ScorePlate value={odds} size={14} logoFor={dest} /> : null}
    </View>
  );
}

export function NextFlightCard({ hotels, trips, onOpen, fill = false }: { hotels: Hotel[]; trips: TripCollection[]; onOpen: () => void; fill?: boolean }) {
  const next = useNextFlight(trips);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const trip = next ? trips.find((tr) => tr.id === next.tripId) : undefined;
  const dest = next?.toHotel ? byId.get(next.toHotel) : undefined;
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
  const cover = dest ?? (trip ? trip.hotelIds.map((id) => byId.get(id)).find((h): h is Hotel => Boolean(h)) : undefined) ?? (next ? undefined : fallback);
  const days = next ? calendarDaysUntil(next.leg.date) : null;
  const when = days == null ? '' : upper(inTime(days));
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
              <FlightHotelLine dest={dest} trip={tripNameFor(trip.name, next.leg, t('to'))} />
              <ShareFlightChip leg={next.leg} stayHotel={dest ?? null} demo={next.demo} />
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
export function TripMapTile({ hotels, trips, height, onOpen, flex = 1.55, children, glance = false, tripId, hotelCards = false, coverRight = 0, logoPins = false, flyTop, plain = false }: { hotels: Hotel[]; trips: TripCollection[]; height: number; onOpen: () => void; flex?: number; children?: React.ReactNode; glance?: boolean; tripId?: string; hotelCards?: boolean; coverRight?: number; logoPins?: boolean; flyTop?: number; plain?: boolean }) {
  const home = useHomeTrip(hotels, trips, 0);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const picked = tripId ? trips.find((tr) => tr.id === tripId) : undefined;
  const stops = picked ? picked.hotelIds.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h)) : home.stops;
  const scores = stops.map((h) => computeStayOdds(h).greatStayOdds).filter((x): x is number => typeof x === 'number');
  const tripScore = picked ? (scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null) : home.tripScore;
  const geo = stops.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng));
  const { isDark } = useThemeColors();
  if (geo.length < 1) return null;
  const demo = (picked ? picked.id : home.trip?.id) === SHOWCASE_ID;
  const map = (
    <View style={{ ...(demo ? null : { flex }), height, borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: isDark ? dkTone('#0B0D12') : '#0B0D12' }}>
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
        plain={plain}
        coverRight={coverRight}
        onOpenFullMap={onOpen}
        onSelectStop={onOpen}
      />
      {children}
    </View>
  );
  return demo ? <View style={{ flex, gap: 4 }}>{map}<DemoTripRibbon tripId={SHOWCASE_ID} /></View> : map;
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
        setMeta({ start: plannedStart(m) || undefined, nights: hotelId ? m?.nightsByHotel?.[hotelId] : undefined });
      })
      .catch(() => undefined);
  }, [tripId, hotelId]);
  return { trip, hotel, start: meta?.start, nights: meta?.nights ?? 3 };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The check-in card, laid out like the check-in Live Activity: the hotel's photo, its logo and CHECK-IN with the score
 * pill on top, then the name, the date and the countdown, a dot for each night. Shown with the flight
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
    style={{ minHeight: 200, borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: '#000000', padding: 16, justifyContent: 'space-between', gap: 14, flex: fill ? 1 : undefined }}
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
        <ScorePlate value={odds} size={18} logoFor={hotel} />
      ) : null}
    </View>
    <View>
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
          <Text style={{ color: '#FF8C5A', fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{upper(inTime(checkInDays))}</Text>
        ) : null}
      </View>
    </View>
  </PressableBounce>
  );
}

const AREA_WORDS = ['bali', 'lombok', 'gili', 'maldives', 'bangkok', 'thailand', 'tokyo', 'japan', 'dubai', 'seychelles', 'greece', 'italy', 'paris', 'london', 'switzerland', 'singapore', 'vietnam', 'krabi', 'koh samui', 'iceland'];

/** A clean hotel or destination photo for a film (never the busy YouTube thumbnail). */
export function filmPhoto(v: VideoItem, hotels: Hotel[]) {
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

/** Trip buttons on the Home map (‹ Iceland · Thailand · … ›): the map and the trip details change together. */
export function TripPager({ list, idx, onPick, right, alignLeft = false }: { list: TripCollection[]; idx: number; onPick: (i: number) => void; right: number; alignLeft?: boolean }) {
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
 * The flight trip card, laid out like the flight Live Activity (photo ring · flight + route · city over the landing
 * flaps; departs · at home; the trip and its score). Used on every Home that has a trip with a flight: iPhone, iPad,
 * the Duo (open, half-open and folded) and Android tablets. fill: grows to fill its column, rows spread out.
 */
/** the demo flight's stage while the demo is playing (null otherwise), kept up to date */
export function useDemoFlightState(on: boolean): DemoFlightState | null {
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
  // the hotel this flight takes you to, with its own score: the trip's name beside an average read as the flight's score
  // (Oliver, 28 Dec 2026: "I'm guessing the 92% is the hotel, but it has it as the flight")
  const dest = next.toHotel ? byId.get(next.toHotel) : undefined;
  const leg = next.leg;
  const hold = useFlightHold(next, trip.name);
  // calendar days to the flight's own day, counted like every other screen (lib/countdown)
  const days = calendarDaysUntil(leg.date);
  const when = days == null || days < 0 ? '' : ` ${upper(inTime(days))}`;
  const demo = trip.id === 'trip_showcase_asia_maldives';
  const label = demo ? t('DEMO TRIP') : t('YOUR TRIP');
  const lt = legTimes(leg, homeZone);
  // the clock at home, live, whenever any part of the flight is on another clock (Oliver 20 Dec: home time at all times)
  const homeNow = useHomeNow(homeZone, awayFromHome(leg.fromCode, leg.toCode, homeZone));
  // what the time under it is, and where: "UK 06:15" beside "AT HOME 18:16" read as one moment on two clocks a minute
  // apart, when one was the landing and the other the time now (Oliver, 28 Dec 2026)
  const town = airportTown(leg.toCode) || lt.arrivePlace || leg.toCode || '';
  const photo = dest ?? stops[0];
  const ring = compact ? 50 : 56;
  // Oliver 11 Dec (flying BA800): on the day the card should follow the flight like the Live Activity, with terminal,
  // gate, seat and live status, not sit on the times. From 24 h before take-off until 3 h after landing.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const demoSt = useDemoFlightState(demo);
  // with the landing time, so the Home card also gets the halfway check and the baggage belt after landing
  const live = useLiveFlight(demo ? undefined : leg.carrier, leg.date, lt.depart ?? undefined, lt.arrive && !lt.estimated ? lt.arrive : undefined, legEnds(leg));
  // the live times (late take-off, new landing) drive the countdown and the air/landed switch too, so "lands in" counts
  // to the same landing as the flaps, the Flights page and the Lock Screen (Oliver 19 Dec, LO 1285)
  const liveLt = applyLiveTimes(lt, live);
  const depMs = liveLt.depart?.getTime();
  const arrMs = liveLt.arrive && !lt.estimated ? liveLt.arrive.getTime() : depMs ? depMs + 3 * 3600000 : undefined;
  const dayOf = !demo && depMs != null && arrMs != null && now > depMs - 24 * 3600000 && now < arrMs + 3 * 3600000;
  const stage: 'before' | 'air' | 'landed' = !dayOf || now < (depMs ?? 0) ? 'before' : now < (arrMs ?? 0) ? 'air' : 'landed';
  // no news since it was due to leave: the Lock Screen card's and the widgets' words, never "In the air" or "Took off" by the clock alone
  const onlyDue = stage === 'air' && legOnlyDue(live, leg, depMs, arrMs, now);
  // and after landing: nobody ever said it took off
  const neverHeard = onlyDue || (stage === 'landed' && arrMs != null && legOnlyDue(live, leg, depMs, arrMs, arrMs - 1));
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
          { k: t('LANDS AT'), v: live?.arrive.terminal ? `${t('Terminal')} ${live.arrive.terminal}` : '' },
          { k: t('BELT'), v: live?.arrive.baggage || '' },
          { k: t('SEAT'), v: stage === 'air' ? leg.seat || '' : '' },
          // no LANDS tile: the flaps above already show the landing, from the same live times (it read the raw estimate,
          // "LANDS 01:37" under flaps saying 02:19 after a 39 min late take-off; Oliver 19 Dec, LO 1285)
        ].filter((x) => x.v);
  // a tall card had only black under its lines (Oliver, 28 Dec 2026): your plane fills whatever room is left
  // once there it stays unless the room really goes: it takes 12 pt itself, so at 90 to 102 it hid and showed for ever, the
  // airline's logo blinking (Oliver's open Duo, 31 Dec 2026)
  const [room, setRoom] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const kind = aircraftName(live?.aircraft ?? leg.aircraft);
  const planes = planePhotos(leg.carrier, live?.aircraft ?? leg.aircraft).map((x) => x.uri);
  const land = airportCountry((leg.toCode || '').toUpperCase());
  const plane = planes.find((x) => !failed.includes(x));
  // no photo of that plane: the place you fly to, from inside the app. Asked for online, Mexico, the US, the UK and nine
  // more had none there, and the card was a big black box (Oliver's Duo, 29 Dec 2026: LHR to MEX); never black: the globe
  const city = cityPhoto(leg.toCode);
  const wide = plane ? { uri: plane } : city && !failed.includes(city.uri) ? city : land && !failed.includes(land) ? countryPhoto(land) : GLOBE;
  // under it until it has come (or without internet, in the air): the place you fly to, from inside the app, never black
  const under = city ? GLOBE : (land ? countryPhoto(land) : null) ?? GLOBE;
  // a wide card (open phone, tablet) was half empty: the route on a map stands beside the times, and the flight's own
  // facts fill the rest (Oliver, 28 Dec 2026: "not very efficient use of space")
  const { width: winW } = useWindowDimensions();
  const [cardW, setCardW] = useState(0);
  // the top half of a phone folded like a laptop is wide and low: the flight's lines stand in two columns along the foot, so
  // the photo has the rest. In one column it had no room and the box was mostly black (Oliver's Pixel, 30 Dec 2026); beside
  // the lines it was a tall slice with the plane's nose and tail cut off (31 Dec 2026)
  const [box, setBox] = useState({ w: 0, h: 0 });
  const side = fill && box.w >= 560 && box.h < box.w * 0.75;
  const beside = !fill && cardW >= 520 && canMapFlight(leg.fromCode, leg.toCode);
  // the card in a column of an open phone or a tablet: the plane stands over it there too, never only black (29 Dec 2026)
  const strip = !fill && !compact && !beside && cardW > 0 && winW >= 600;
  // a phone gets the flight's facts too when the airport has said nothing yet (terminal, gate): one lone tile sat there
  const factsOn = beside || (!fill && cardW > 0 && dayOf && !tiles.length);
  const [apA, apB] = factsOn ? [airportByCode(leg.fromCode), airportByCode(leg.toCode)] : [null, null];
  const km = apA && apB ? kmBetween(apA, apB) : 0;
  const facts = !factsOn ? [] : [
    ...(stage === 'before' ? [] : [{ k: neverHeard ? t('DEPARTS') : t('TOOK OFF'), v: (liveLt.departLocal || leg.departTime || '').split(' ')[0] }]),
    { k: t('FLIGHT TIME'), v: lt.durationLabel || '' },
    { k: t('DISTANCE'), v: km ? (/^en-(GB|US)/.test(Intl.DateTimeFormat().resolvedOptions().locale || '') ? `${fmtNum(Math.round(km * 0.621371))} mi` : `${fmtNum(Math.round(km))} km`) : '' },
  ].filter((x) => x.v);
  if (kind && dayOf && !factsOn && tiles.length < 3) tiles.push({ k: t('PLANE'), v: kind });
  const tileRows = [tiles, facts, factsOn && kind ? [{ k: t('PLANE'), v: kind }] : []].filter((x) => x.length);
  const mapStage = demo ? (demoSt?.stage === 'air' ? 'air' : demoSt?.stage === 'landed' ? 'landed' : 'before') : stage;
  const part = depMs && arrMs && arrMs > depMs ? (now - depMs) / (arrMs - depMs) : 0;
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
        ? onlyDue && landLocal ? upper(t('Due to land {time}', { time: landLocal })) : `${t('IN THE AIR')} · ${t('LANDS IN')}`
        : t('LANDED');
  const tiled = tileRows.map((row) => (
    <View key={row[0].k} style={{ flexDirection: 'row', gap: 8 }}>
      {row.map((x: { k: string; v: string; color?: string }) => (
        <View key={`${x.k}${Math.round(cardW)}`} style={{ /* as wide as its words need, so no label is cut ("FLIGHT…") */ flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, backgroundColor: '#1C1916', borderRadius: 14, paddingVertical: 8, paddingHorizontal: row.length > 2 ? 8 : 10 }}>
          <Text style={{ color: '#C9BFB3', fontSize: 10.5, fontWeight: '900', letterSpacing: row.length > 2 ? 0.2 : 0.7 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{x.k}</Text>
          <Text style={{ color: x.color || '#FFFFFF', fontSize: 19, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{x.v}</Text>
        </View>
      ))}
    </View>
  ));
  const foot = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <FlightHotelLine dest={dest} trip={tripNameFor(trip.name, leg, t('to'))} />
      <ShareFlightChip leg={leg} stayHotel={dest ?? null} demo={demo} />
    </View>
  );
  const landing = `${(demo ? demoSt?.stage : stage) === 'landed' ? t('LANDED') : t('LANDS')}${town ? ` · ${upper(town)}` : ''}`;
  return (
    <PressableBounce scaleTo={0.97} wrapStyle={{ marginBottom, flex: fill ? 1 : undefined }}
      {...hold.press}
      onPress={() => {
        lightImpact();
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${tripNameFor(trip.name, leg, t('to'))}. ${[leg.carrier, leg.fromCode && leg.toCode ? `${leg.fromCode} to ${leg.toCode}` : null].filter(Boolean).join(', ')}. ${dest ? `${dest.name}${computeStayOdds(dest).greatStayOdds != null ? `, ${computeStayOdds(dest).greatStayOdds}% StayOdds` : ''}` : ''}`}
      android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
      style={{ backgroundColor: '#000000', borderRadius: Platform.OS === 'android' ? 28 : 32, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, gap: 12, overflow: 'hidden', flex: fill ? 1 : undefined }}
    >
      {hold.sheet}
      {fill ? <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setBox((b) => (Math.abs(b.w - w) < 1 && Math.abs(b.h - h) < 1 ? b : { w, h })); }} /> : null}
      {fill ? (
        <View style={{ flex: 1, minHeight: 0, marginHorizontal: -16, marginTop: -14, marginBottom: room ? 0 : -12 }} onLayout={(e) => { const { height: h } = e.nativeEvent.layout; setRoom((r) => h >= (r ? 74 : 90)); }}>
          {room ? (
            <>
              <ExpoImage source={wide} placeholder={under} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} onError={() => { const gone = plane ?? (city && !failed.includes(city.uri) ? city.uri : land); if (gone) setFailed((x) => (x.includes(gone) ? x : [...x, gone])); }} />
              <View style={{ position: 'absolute', left: 14, bottom: 10 }}><AirlineBadge carrier={leg.carrier} height={28} /></View>
            </>
          ) : null}
        </View>
      ) : null}
      {strip ? (
        <View style={{ height: 132, marginHorizontal: -16, marginTop: -14 }}>
          <ExpoImage source={wide} placeholder={under} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} onError={() => { const gone = plane ?? (city && !failed.includes(city.uri) ? city.uri : land); if (gone) setFailed((x) => (x.includes(gone) ? x : [...x, gone])); }} />
          <View style={{ position: 'absolute', left: 14, bottom: 10 }}><AirlineBadge carrier={leg.carrier} height={28} /></View>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 16 }} onLayout={(e) => setCardW(e.nativeEvent.layout.width)}>
      <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
      {/* row 1, as in the island: photo ring · flight + route · city over the landing flaps */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {/* a flight with no hotel yet has no photo for the ring: an empty black circle stood there (28 Dec 2026) */}
        {hideRing || !photo ? null : (
          // the destination in its ring, as in the island (left out when a big photo of the same hotel is right there)
          <View style={{ width: ring, height: ring, borderRadius: ring / 2, borderWidth: 3, borderColor: '#E8501A', padding: 2 }}>
            <View style={{ flex: 1, borderRadius: ring / 2, overflow: 'hidden', backgroundColor: '#2A221D' }}>
              <ExpoImage source={resolveHotelPhotoSource(photo.id, photo.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            </View>
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          {beside ? <View style={{ alignSelf: 'flex-start', marginBottom: 6 }}><AirlineBadge carrier={leg.carrier} height={24} /></View> : null}
          <Text style={{ color: '#FFB547', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }} numberOfLines={1}>
            {/* as in the island: the flight code (and DEMO); how long until it goes sits by DEPARTS below */}
            {(leg.carrier ? [leg.carrier, demo ? t('DEMO') : null] : [label]).filter(Boolean).join(' · ')}
          </Text>
          {/* drawn afresh at each width: Android kept the shrunken size after a phone was folded shut (28 Dec 2026) */}
          <Text key={`route${Math.round(cardW)}`} style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {leg.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : trip.name}
          </Text>
        </View>
        {landLocal ? (
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text style={{ color: '#C9BFB3', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }} numberOfLines={1}>
              {landing}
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
            <Text key={`left${Math.round(cardW)}`} style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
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
            <Text style={{ color: '#C9BFB3', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>{t('NOW AT HOME')}</Text>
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
      {side ? null : tiled}
      </View>
      {side ? <View style={{ flex: 1, minWidth: 0, justifyContent: 'space-between', gap: 12 }}>{tiled}{foot}</View> : null}
      {beside ? (
        <View style={{ flex: 1, minHeight: 200 }}>
          <FlightMiniMap carrier={leg.carrier} fromCode={leg.fromCode} toCode={leg.toCode} stage={mapStage} part={part} now={now} delay={stage === 'before' || demo ? delay : landsLateBy(liveLt)} cancelled={cancelled} demo={demo} />
        </View>
      ) : null}
      </View>
      {/* row 3: the hotel it takes you to and its score, like the hotel line under the island, and Share (Oliver 11 Dec) */}
      {side ? null : foot}
    </PressableBounce>
  );
}
