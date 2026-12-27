import { Ionicons } from '../lib/SystemIcon';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FullPageBar } from './SimplePageBar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Modal } from './SheetModal';
import { useSafeAreaInsets } from '../lib/safeArea';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useFoldablePosture } from '../lib/layout';
import { pickRoadPhoto } from '../lib/roadPhotos';
import { getCurrentLocation, getLastLocation, requestLocation } from '../lib/nearby';
import {
  DRIVE_HOURS,
  fetchRoute,
  fmtDrive,
  fmtKm,
  planDays,
  searchPlaces,
  thinLine,
  type HotelPick,
  type RoadDay,
  type RoadPlace,
  type RouteResult,
} from '../lib/roadTrip';
import { useStayOdds } from '../lib/store';
import { Text, TextInput } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { BrandPlate } from './BrandPlate';
import RoadTripMap from './RoadTripMap';
import type { RoadTripMapHotel } from './RoadTripMap.types';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { usesMiles } from '../lib/units';

const CORAL = '#E8501A';

type Target = 'start' | 'finish' | number;

/** Example drives shown before anything is picked, only when both towns are in the hotel list. */
const EXAMPLES: [string, string][] = [
  ['London', 'Edinburgh'],
  ['Nice', 'Florence'],
  ['Los Angeles', 'San Francisco'],
  ['Cape Town', 'Hermanus'],
  ['Lisbon', 'Porto'],
  ['Sydney', 'Melbourne'],
  ['Munich', 'Vienna'],
  ['Bangkok', 'Chiang Mai'],
];

/**
 * Road trip hotels: pick a start and a finish (and up to two stops), say how long you like to drive each day, and
 * get the best StayOdds hotels for every night on the road. Phones: map on top, days underneath. Open Duo,
 * foldables and tablets: map on one side, days on the other.
 */
export default function RoadTripPlanner() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark, colors } = useThemeColors();
  const { width: winW, height: winH } = useWindowDimensions();
  const { isBook, posture, foldGap } = useFoldablePosture();
  const { hotels, tripCollections, createTripCollection, toggleHotelInCollection } = useStayOdds();

  const [boxW, setBoxW] = useState(0);
  // the stacked layout's own height and its list's, so the photo or map above can grow into what would otherwise be an
  // empty lower half (QA 12 Dec 2026: an upright iPad showed the form and then half a screen of nothing)
  const [boxH, setBoxH] = useState(0);
  const [listH, setListH] = useState(0);
  const width = boxW || winW;
  const halves = isBook || posture === 'flat';
  // side by side only when there's width to spare: an iPad held upright (952 wide) squeezed the map into a 276 pt strip
  // that cut off the start and finish, so tall screens stack the map over the list like a phone (QA 12 Dec 2026)
  const wide = width >= 700 && (halves || width > winH * 0.9);
  const panelW = wide ? (halves ? Math.floor((width - foldGap) / 2) : Math.min(480, Math.max(380, Math.round(width * 0.42)))) : width;

  const [start, setStart] = useState<RoadPlace | null>(null);
  const [finish, setFinish] = useState<RoadPlace | null>(null);
  const [stops, setStops] = useState<RoadPlace[]>([]);
  const [hours, setHours] = useState<number>(4);
  const [picker, setPicker] = useState<Target | null>(null);
  const [fetched, setFetched] = useState<{ key: string; route: RouteResult } | null>(null);
  const [focus_, setFocus_] = useState<{ key: string; n: number } | null>(null);
  const [tripId, setTripId] = useState<string | null>(null);
  const reqId = useRef(0);

  // fetch the drive whenever the places change (not the hours: those only re-cut the same road)
  const routeKey = [start, ...stops, finish].map((p) => (p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : '-')).join(';');
  useEffect(() => {
    if (!start || !finish) return;
    const id = ++reqId.current;
    void fetchRoute([start, ...stops, finish]).then((r) => {
      if (id === reqId.current) setFetched({ key: routeKey, route: r });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);
  const route = start && finish && fetched?.key === routeKey ? fetched.route : null;
  const loading = !!start && !!finish && fetched?.key !== routeKey;
  // the chosen night belongs to this route and these hours only
  const focusKey = `${routeKey}|${hours}`;
  const focusDay = focus_?.key === focusKey ? focus_.n : null;
  const setFocusDay = (n: number | null) => setFocus_(n == null ? null : { key: focusKey, n });

  const days = useMemo<RoadDay[]>(() => (route ? planDays(route, hours, hotels, finish?.label) : []), [route, hours, hotels, finish]);
  const line = useMemo(() => (route ? thinLine(route.coords) : []), [route]);

  // ----- trip -----
  const trip = tripCollections.find((c) => c.id === tripId) ?? null;
  const nightOf = useMemo(() => {
    const m = new Map<string, number>();
    days.forEach((d) => d.picks.forEach((p) => m.set(p.hotel.id, d.day)));
    return m;
  }, [days]);
  const addToTrip = useCallback(
    (hotelId: string) => {
      if (!trip) {
        const name = start && finish ? t('Road trip: {a} to {b}', { a: start.label, b: finish.label }) : t('Road trip');
        const c = createTripCollection(name, hotelId);
        if (c) setTripId(c.id);
        return;
      }
      if (trip.hotelIds.includes(hotelId)) {
        toggleHotelInCollection(trip.id, hotelId);
        return;
      }
      // a trip lists its newest hotel first: take off the earlier nights, add this one, put them back, so the
      // trip reads night 1, night 2, night 3 whatever order they were added in
      const k = nightOf.get(hotelId) ?? Infinity;
      const earlier = trip.hotelIds.filter((id) => (nightOf.get(id) ?? Infinity) < k);
      earlier.forEach((id) => toggleHotelInCollection(trip.id, id));
      toggleHotelInCollection(trip.id, hotelId);
      [...earlier].sort((a, b) => (nightOf.get(b) ?? 0) - (nightOf.get(a) ?? 0)).forEach((id) => toggleHotelInCollection(trip.id, id));
    },
    [trip, start, finish, nightOf, createTripCollection, toggleHotelInCollection],
  );

  // ----- map -----
  const nights = useMemo(() => days.filter((d) => !d.isFinish).map((d) => ({ n: d.day, at: d.end, label: `${t('Night')} ${d.day}` })), [days]);
  const mapHotels = useMemo<RoadTripMapHotel[]>(() => {
    const list: HotelPick[] = focusDay ? (days[focusDay - 1]?.picks ?? []) : days.map((d) => d.picks[0]).filter(Boolean);
    return list.slice(0, 12).map((p) => ({ id: p.hotel.id, name: p.hotel.name, brand: p.hotel.brand, lat: p.hotel.lat, lng: p.hotel.lng, pct: p.pct }));
  }, [days, focusDay]);
  const focus = focusDay ? (days[focusDay - 1]?.end ?? null) : null;

  // ----- scrolling the list to a night tapped on the map -----
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const daysTop = useRef(0);
  const dayY = useRef<Record<number, number>>({});
  const showDay = (n: number) => {
    setFocusDay(n);
    const y = dayY.current[n];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, daysTop.current + y - 12), animated: true });
  };

  // hero photo before a route exists: a famous road (Route 66, Trollstigen...), the one in the route's country if we have it
  const heroRoad = useMemo(() => pickRoadPhoto(finish?.sub ?? start?.sub ?? null), [start, finish]);

  // the example drives search every town of 4,000 hotels: done just after the screen is up, not before it opens (QA
  // 12 Dec: Road trip took ~2 s to open from Trips and the demo menu, iPad too)
  // a drive picked on the simple page, once the hotels are in memory
  const asked = useLocalSearchParams<{ from?: string; to?: string }>();
  const taken = useRef(false);
  useEffect(() => {
    if (taken.current || !asked.from || !asked.to || !hotels.length) return;
    const pa = searchPlaces(asked.from, hotels, 5).find((p) => p.kind === 'city');
    const pb = searchPlaces(asked.to, hotels, 5).find((p) => p.kind === 'city');
    if (!pa || !pb) return;
    taken.current = true;
    setStart(pa);
    setFinish(pb);
  }, [asked.from, asked.to, hotels]);

  const [examples, setExamples] = useState<[RoadPlace, RoadPlace][]>([]);
  useEffect(() => {
    let live = true;
    const job = setTimeout(() => {
      const out: [RoadPlace, RoadPlace][] = [];
      for (const [a, b] of EXAMPLES) {
        const pa = searchPlaces(a, hotels, 3).find((p) => p.kind === 'city');
        const pb = searchPlaces(b, hotels, 3).find((p) => p.kind === 'city');
        if (pa && pb) out.push([pa, pb]);
        if (out.length >= 4) break;
      }
      if (live) setExamples(out);
    }, 350);
    return () => {
      live = false;
      clearTimeout(job);
    };
  }, [hotels]);

  const th = {
    canvas: { backgroundColor: colors.bgCanvas },
    card: { backgroundColor: colors.bgWhite, borderColor: colors.border },
    ink: { color: colors.inkPrimary },
    ink2: { color: colors.inkSecondary },
    muted: { color: colors.inkMuted },
  };

  const totalMin = route?.durationMin ?? 0;
  const hasRoute = !!route && !!start && !!finish;
  // beside the map, as many whole cards as the column holds, with no card cut at its edge (QA 12 Dec 2026, open Duo):
  // the column less its padding (16 each side), the day's border and the row's own padding (14 each side)
  const rowW = panelW - 32 - 3 - 28;
  const perRow = Math.max(1, Math.floor((rowW + 12) / (230 + 12)));
  const cardW = wide ? Math.floor((rowW - 12 * (perRow - 1)) / perRow) : Math.min(300, Math.max(230, width - 72));

  // ----- pieces -----
  const field = (target: Target, place: RoadPlace | null, placeholder: string, dot: string) => (
    <View style={styles.fieldRow} key={String(target)}>
      <View style={[styles.fieldDot, { backgroundColor: dot }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={place ? place.label : placeholder}
        onPress={() => {
          selectionTick();
          setPicker(target);
        }}
        style={[styles.field, { backgroundColor: isDark ? colors.bgWarm : colors.bgCanvas, borderColor: colors.border }]}
      >
        <Text style={[styles.fieldText, place ? th.ink : th.muted]} numberOfLines={1}>
          {place ? place.label : placeholder}
        </Text>
        {place?.sub ? (
          <Text style={[styles.fieldSub, th.muted]} numberOfLines={1}>
            {place.sub}
          </Text>
        ) : null}
      </Pressable>
      {typeof target === 'number' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Remove stop')}
          hitSlop={10}
          onPress={() => {
            lightImpact();
            setStops((s) => s.filter((_, i) => i !== target));
          }}
          style={styles.fieldX}
        >
          <Ionicons name="close-circle" size={26} color={colors.inkMuted} />
        </Pressable>
      ) : null}
    </View>
  );

  const form = (
    <View style={[styles.card, th.card]}>
      {field('start', start, t('Where are you starting?'), '#0B7A7A')}
      {stops.map((s, i) => field(i, s, t('Add a stop'), '#334155'))}
      {field('finish', finish, t('Where are you heading?'), CORAL)}
      <View style={styles.formFoot}>
        {stops.length < 2 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              selectionTick();
              setPicker(stops.length);
            }}
            style={styles.addStop}
          >
            <Ionicons name="add-circle" size={20} color={colors.accent} />
            <Text style={[styles.addStopText, { color: colors.accent }]}>{t('Add a stop on the way')}</Text>
          </Pressable>
        ) : (
          <View />
        )}
        {start && finish ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Swap start and finish')}
            hitSlop={8}
            onPress={() => {
              lightImpact();
              setStart(finish);
              setFinish(start);
              setStops((s) => [...s].reverse());
            }}
          >
            <Ionicons name="swap-vertical" size={22} color={colors.inkSecondary} />
          </Pressable>
        ) : null}
      </View>
      <Text style={[styles.label, th.ink2]}>{t('Driving each day')}</Text>
      <View style={styles.hoursRow}>
        {DRIVE_HOURS.map((h) => {
          const on = h === hours;
          return (
            <Pressable
              key={h}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => {
                selectionTick();
                setHours(h);
                setFocusDay(null);
              }}
              style={[styles.hourPill, { borderColor: on ? CORAL : colors.border, backgroundColor: on ? CORAL : 'transparent' }]}
            >
              <Text style={[styles.hourText, { color: on ? '#FFFFFF' : colors.inkPrimary }]}>{`${h} h`}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const summary = hasRoute ? (
    <View style={styles.summary}>
      <Text style={[styles.summaryBig, th.ink]}>
        {days.length === 1 ? t('One day on the road') : t('{n} days on the road', { n: days.length })}
      </Text>
      <Text style={[styles.summarySub, th.ink2]}>
        {`${fmtDrive(totalMin)} ${t('driving')}, ${fmtKm(route!.distanceKm)}`}
        {days.length > 1 ? `, ${t('about {d} a day', { d: fmtDrive(totalMin / days.length) })}` : ''}
      </Text>
      {route!.approximate ? (
        <View style={[styles.approx, { backgroundColor: isDark ? '#3A2A12' : '#FEF3C7' }]}>
          <Ionicons name="information-circle" size={18} color="#B45309" />
          <Text style={styles.approxText}>{t('Approximate: we could not reach the route service, so this is a straight line with extra for the roads.')}</Text>
        </View>
      ) : null}
    </View>
  ) : null;

  const hotelCard = (p: HotelPick) => {
    const h = p.hotel;
    const inTrip = !!trip?.hotelIds.includes(h.id);
    const src = resolveHotelPhotoSource(h.id, h.thumbnail);
    const detour = p.detourMin < 5 ? t('Right on your route') : t('{m} min detour', { m: p.detourMin });
    return (
      <View key={h.id} style={[styles.hotel, th.card, { width: cardW }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${h.name}${p.pct != null ? `, ${p.pct}% StayOdds` : ''}`}
          onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id } })}
        >
          <View style={styles.photo}>
            {src ? <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
            <SmoothShade stops={[[0, 0.15], [0.25, 0], [0.45, 0], [1, 0.85]]} />
            {p.pct != null ? (
              <View style={styles.pct}>
                <Text style={styles.pctText}>{`${p.pct}%`}</Text>
              </View>
            ) : null}
            <View style={styles.photoBottom}>
              <BrandPlate brand={h.brand} hotelId={h.id} height={26} maxWidth={110} style={{ marginBottom: 6 }} />
              <Text style={styles.hotelName} numberOfLines={2}>
                {h.name}
              </Text>
              <Text style={styles.hotelLoc} numberOfLines={1}>
                {[h.location, h.country].filter(Boolean).join(', ')}
              </Text>
            </View>
          </View>
        </Pressable>
        <View style={styles.hotelFoot}>
          <View style={styles.detour}>
            <Ionicons name="car-outline" size={18} color={colors.inkSecondary} />
            <Text style={[styles.detourText, th.ink2]} numberOfLines={1}>
              {detour}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: inTrip }}
            onPress={() => addToTrip(h.id)}
            style={[styles.addBtn, inTrip ? { backgroundColor: colors.accentSoft, borderColor: colors.accent } : { backgroundColor: CORAL, borderColor: CORAL }]}
          >
            <Ionicons name={inTrip ? 'checkmark' : 'add'} size={18} color={inTrip ? colors.accent : '#FFFFFF'} />
            <Text style={[styles.addText, { color: inTrip ? colors.accent : '#FFFFFF' }]}>{inTrip ? t('In your trip') : t('Add to trip')}</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  const dayCard = (d: RoadDay) => {
    const on = focusDay === d.day;
    const title = d.isFinish
      ? t('Arrive in {p}', { p: d.nearName ?? finish?.label ?? '' })
      : d.nearName
        ? t('Night {n} near {p}', { n: d.day, p: d.nearName })
        : t('Night {n} on the road', { n: d.day });
    return (
      <View
        key={d.day}
        onLayout={(e) => {
          dayY.current[d.day] = e.nativeEvent.layout.y;
        }}
        style={[styles.day, th.card, on && { borderColor: CORAL }]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            selectionTick();
            setFocusDay(on ? null : d.day);
          }}
          style={styles.dayHead}
        >
          <View style={[styles.dayNum, { backgroundColor: d.isFinish ? '#0B7A7A' : CORAL }]}>
            {d.isFinish ? <Ionicons name="flag" size={18} color="#FFFFFF" /> : <Text style={styles.dayNumText}>{d.day}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.dayTitle, th.ink]} numberOfLines={2}>
              {title}
            </Text>
            <Text style={[styles.daySub, th.ink2]}>
              {`${t('Day {n}', { n: d.day })}: ${fmtDrive(d.endMin - d.startMin)}, ${fmtKm(d.endKm - d.startKm)}`}
            </Text>
          </View>
          <Ionicons name={on ? 'map' : 'map-outline'} size={22} color={on ? CORAL : colors.inkMuted} />
        </Pressable>
        {d.picks.length ? (
          <>
            {d.wider ? <Text style={[styles.wider, th.muted]}>{usesMiles() ? t('Nothing within 25 miles, so these are a little further.') : t('Nothing within 40 km, so these are a little further.')}</Text> : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hotelRow} decelerationRate="fast" snapToInterval={cardW + 12} snapToAlignment="start">
              {d.picks.map(hotelCard)}
            </ScrollView>
          </>
        ) : (
          <Text style={[styles.none, th.ink2]}>
            {t('No StayOdds hotels near this stop yet. Try a different number of hours a day to move the night.')}
          </Text>
        )}
      </View>
    );
  };

  const intro = (
    <View style={styles.introBox}>
      <Text style={[styles.introText, th.ink2]}>
        {t('Pick where you start and finish. We will split the drive into days and find the best hotels for every night.')}
      </Text>
      {examples.length ? (
        <>
          <Text style={[styles.label, th.ink2, { marginTop: 14 }]}>{t('Or try one of these')}</Text>
          <View style={styles.examples}>
            {examples.map(([a, b]) => (
              <Pressable
                key={`${a.id}-${b.id}`}
                accessibilityRole="button"
                onPress={() => {
                  lightImpact();
                  setStops([]);
                  setStart(a);
                  setFinish(b);
                }}
                style={[styles.example, { borderColor: colors.unchartedBorder, backgroundColor: colors.unchartedTint }]}
              >
                <Text style={[styles.exampleText, { color: isDark ? '#FFB08A' : '#9A3412' }]}>{`${a.label} to ${b.label}`}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );

  /** a banner of at least `base` points that also takes up any room the list below leaves empty (most of the screen) */
  const fillTo = (base: number) => (boxH > 0 && listH > 0 ? Math.round(Math.max(base, Math.min(boxH * 0.62, boxH - listH))) : base);

  const hero = (tall: boolean) => (
    // a phone keeps the 170 pt banner; an upright iPad gets a deeper one (the 1600 px road photo across ~1000 pt)
    <View style={[styles.hero, tall ? StyleSheet.absoluteFill : { height: fillTo(width >= 700 ? Math.round(Math.min(340, width * 0.32)) : 170) }]}>
      <Image source={heroRoad.src} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
      {/* the shade rises higher behind the words, so the coral ROAD TRIP line reads on a bright sky (QA 12 Dec 2026) */}
      <SmoothShade stops={[[0, 0.1], [0.25, 0], [0.42, 0.22], [0.7, 0.55], [1, 0.85]]} />
      <View style={styles.heroText}>
        <Text style={styles.kicker}>{t('ROAD TRIP')}</Text>
        <Text style={styles.heroTitle}>{t('Hotels for every night of the drive')}</Text>
        <View style={styles.heroRoadRow}>
          <Ionicons name="car-sport" size={14} color="rgba(255,255,255,0.9)" />
          <Text style={styles.heroRoad} numberOfLines={1}>{`${heroRoad.road}, ${heroRoad.place}`}</Text>
        </View>
      </View>
      <Text style={styles.heroCredit} numberOfLines={1}>{heroRoad.credit}</Text>
    </View>
  );

  const mapOrHero = (tall: boolean) =>
    start || finish ? (
      // an upright iPad gets a deeper map (the phone's 360 pt cap left a letterbox over a long list)
      <View style={tall ? StyleSheet.absoluteFill : { height: fillTo(width >= 700 ? Math.round(Math.min(620, winH * 0.45)) : Math.round(Math.min(360, Math.max(240, winH * 0.36)))) }}>
        <RoadTripMap
          line={line}
          start={start}
          finish={finish}
          stops={stops}
          nights={nights}
          focus={focus}
          hotels={mapHotels}
          isDark={isDark}
          onPressNight={showDay}
          onPressHotel={(id) => router.push({ pathname: '/hotel/[id]', params: { id } })}
        />
        {loading ? (
          <View style={styles.loading} pointerEvents="none">
            <ActivityIndicator color="#FFFFFF" />
            <Text style={styles.loadingText}>{t('Finding the road')}</Text>
          </View>
        ) : null}
        {focusDay ? (
          <Pressable accessibilityRole="button" onPress={() => setFocusDay(null)} style={styles.wholeRoute}>
            <Ionicons name="expand" size={16} color="#FFFFFF" />
            <Text style={styles.wholeRouteText}>{t('Whole route')}</Text>
          </Pressable>
        ) : null}
      </View>
    ) : (
      hero(tall)
    );

  const list = (
    <>
      <FullPageBar page="roadtrip" noWatch style={{ marginBottom: 12 }} />
      {form}
      {!start || !finish ? intro : null}
      {summary}
      {hasRoute && loading ? null : (
        <View
          onLayout={(e) => {
            daysTop.current = e.nativeEvent.layout.y;
          }}
          style={styles.days}
        >
          {days.map(dayCard)}
        </View>
      )}
      {hasRoute ? (
        <Text style={[styles.foot, th.muted]}>
          {t('Routes from OpenStreetMap (OSRM). Hotels are ranked by StayOdds score, then how far they are off the road.')}
        </Text>
      ) : null}
    </>
  );

  const picking = picker !== null;
  const modal = (
    <PlacePicker
      visible={picking}
      title={picker === 'start' ? t('Where are you starting?') : picker === 'finish' ? t('Where are you heading?') : t('Add a stop')}
      onClose={() => setPicker(null)}
      onPick={(p) => {
        if (picker === 'start') setStart(p);
        else if (picker === 'finish') setFinish(p);
        else if (typeof picker === 'number') setStops((s) => (picker < s.length ? s.map((x, i) => (i === picker ? p : x)) : [...s, p]));
        setPicker(null);
      }}
    />
  );

  if (wide) {
    const listPane = (
      <ScrollView keyboardDismissMode="on-drag"
        ref={scrollRef}
        // a ScrollView grows by default: it took most of the row and left the map a 300 pt strip of blank tiles on the
        // open Duo and a landscape iPad (QA 12 Dec 2026), so it keeps exactly its width
        style={[{ width: panelW, flexGrow: 0, flexShrink: 0 }, th.canvas]}
        // no rail inset here: the app's Stack already pads every pushed screen clear of the Duo's rail, and adding it again
        // left an empty light band between the cards and the rail (QA 12 Dec 2026, open Duo)
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
      >
        {list}
      </ScrollView>
    );
    return (
      <View style={[styles.screen, th.canvas, { flexDirection: 'row' }]} onLayout={(e) => setBoxW(Math.round(e.nativeEvent.layout.width))}>
        <View style={{ flex: 1 }}>{mapOrHero(true)}</View>
        {halves && foldGap ? <View style={{ width: foldGap }} /> : null}
        {listPane}
        {modal}
      </View>
    );
  }

  return (
    <View
      style={[styles.screen, th.canvas]}
      onLayout={(e) => {
        setBoxW(Math.round(e.nativeEvent.layout.width));
        setBoxH(Math.round(e.nativeEvent.layout.height));
      }}
    >
      {mapOrHero(false)}
      <ScrollView keyboardDismissMode="on-drag"
        ref={scrollRef}
        style={styles.screen}
        onContentSizeChange={(_w, h) => setListH((v) => (Math.abs(v - h) < 2 ? v : Math.round(h)))}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        {list}
      </ScrollView>
      {modal}
    </View>
  );
}

/** Search sheet for a place: towns, airports, countries and hotels from the list in memory, plus "My location". */
function PlacePicker({ visible, title, onClose, onPick }: { visible: boolean; title: string; onClose: () => void; onPick: (p: RoadPlace) => void }) {
  const { isDark, colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const { hotels } = useStayOdds();
  const [q, setQ] = useState('');
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState(false);
  const close = () => {
    setQ('');
    setLocError(false);
    onClose();
  };
  const pick = (p: RoadPlace) => {
    setQ('');
    setLocError(false);
    onPick(p);
  };
  const results = useMemo(() => searchPlaces(q, hotels, 12), [q, hotels]);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);

  const useMyLocation = async () => {
    lightImpact();
    setLocating(true);
    setLocError(false);
    try {
      await requestLocation();
      const here = (await getCurrentLocation()) ?? (await getLastLocation());
      if (here) pick({ id: 'me', kind: 'me', label: t('My location'), lat: here.lat, lng: here.lng });
      else setLocError(true);
    } finally {
      setLocating(false);
    }
  };

  const icon = (p: RoadPlace) => {
    if (p.kind === 'hotel' && p.hotelId) {
      const h = byId.get(p.hotelId);
      const src = resolveHotelPhotoSource(p.hotelId, h?.thumbnail);
      if (src) return <Image source={src} style={styles.resultPhoto} contentFit="cover" cachePolicy="memory-disk" />;
    }
    const name = p.kind === 'airport' ? 'airplane' : p.kind === 'country' ? 'flag' : p.kind === 'hotel' ? 'bed' : 'location';
    return (
      <View style={[styles.resultIcon, { backgroundColor: colors.accentSoft }]}>
        <Ionicons name={name} size={20} color={colors.accent} />
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined} onRequestClose={close}>
      <View style={[styles.sheet, { backgroundColor: colors.bgCanvas, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12 }]}>
        <View style={styles.sheetHead}>
          <Text style={[styles.sheetTitle, { color: colors.inkPrimary }]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} onPress={close}>
            <Ionicons name="close-circle" size={30} color={colors.inkMuted} />
          </Pressable>
        </View>
        <View style={[styles.searchBox, { backgroundColor: colors.bgWhite, borderColor: colors.border }]}>
          <Ionicons name="search" size={20} color={colors.inkMuted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            autoCorrect={false}
            placeholder={t('Town, airport or hotel')}
            placeholderTextColor={colors.inkMuted}
            style={[styles.searchInput, { color: colors.inkPrimary }]}
            returnKeyType="search"
          />
        </View>
        <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <Pressable accessibilityRole="button" onPress={useMyLocation} style={[styles.result, { borderColor: colors.borderSoft }]}>
            <View style={[styles.resultIcon, { backgroundColor: isDark ? '#16312F' : '#E6F2F2' }]}>
              {locating ? <ActivityIndicator color={colors.accent} /> : <Ionicons name="navigate" size={20} color={colors.accent} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.resultName, { color: colors.inkPrimary }]}>{t('My location')}</Text>
              <Text style={[styles.resultSub, { color: locError ? '#B45309' : colors.inkMuted }]}>
                {locError ? t('We could not find where you are. Check location is on for StayOdds.') : t('Start from where you are now')}
              </Text>
            </View>
          </Pressable>
          {results.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              onPress={() => {
                selectionTick();
                pick(p);
              }}
              style={[styles.result, { borderColor: colors.borderSoft }]}
            >
              {icon(p)}
              <View style={{ flex: 1 }}>
                <Text style={[styles.resultName, { color: colors.inkPrimary }]} numberOfLines={1}>
                  {p.label}
                </Text>
                {p.sub ? (
                  <Text style={[styles.resultSub, { color: colors.inkMuted }]} numberOfLines={1}>
                    {p.sub}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
          {q.trim().length >= 2 && !results.length ? (
            <Text style={[styles.noResults, { color: colors.inkSecondary }]}>{t('Nothing found. Try a town or airport near where you want to be.')}</Text>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 14 },
  card: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 10 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fieldDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: '#FFFFFF' },
  field: { flex: 1, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, minHeight: 50, justifyContent: 'center' },
  fieldText: { fontSize: 17, fontWeight: '800' },
  fieldSub: { fontSize: 13, marginTop: 1 },
  fieldX: { paddingLeft: 2 },
  formFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 24 },
  addStop: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  addStopText: { fontSize: 15, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '800', letterSpacing: 0.4, marginTop: 4 },
  hoursRow: { flexDirection: 'row', gap: 8 },
  hourPill: { flex: 1, borderWidth: 1.5, borderRadius: 999, paddingVertical: 10, alignItems: 'center' },
  hourText: { fontSize: 16, fontWeight: '900' },
  summary: { gap: 4, paddingHorizontal: 2 },
  summaryBig: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  summarySub: { fontSize: 16, lineHeight: 22 },
  approx: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: 12, padding: 10, marginTop: 6 },
  approxText: { flex: 1, fontSize: 14, lineHeight: 19, color: '#B45309', fontWeight: '700' },
  days: { gap: 14 },
  day: { borderRadius: 20, borderWidth: 1.5, paddingVertical: 14, gap: 10, overflow: 'hidden' },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  dayNum: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayNumText: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  dayTitle: { fontSize: 19, fontWeight: '900', letterSpacing: -0.3 },
  daySub: { fontSize: 15, marginTop: 2 },
  wider: { fontSize: 14, paddingHorizontal: 14 },
  none: { fontSize: 15, lineHeight: 21, paddingHorizontal: 14 },
  hotelRow: { gap: 12, paddingHorizontal: 14 },
  hotel: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  photo: { height: 190, backgroundColor: '#2A2622' },
  pct: { position: 'absolute', top: 10, right: 10, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  pctText: { color: '#FFFFFF', fontWeight: '900', fontSize: 17 },
  photoBottom: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  hotelName: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', letterSpacing: -0.3 },
  hotelLoc: { color: 'rgba(255,255,255,0.92)', fontSize: 14, marginTop: 2 },
  hotelFoot: { padding: 12, gap: 10 },
  detour: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detourText: { fontSize: 15, fontWeight: '700', flex: 1 },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 999, borderWidth: 1.5, paddingVertical: 10 },
  addText: { fontSize: 16, fontWeight: '900' },
  introBox: { paddingHorizontal: 2 },
  introText: { fontSize: 16, lineHeight: 23 },
  examples: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  example: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  exampleText: { fontSize: 15, fontWeight: '800' },
  foot: { fontSize: 13, lineHeight: 19 },
  hero: { overflow: 'hidden', backgroundColor: '#2A2622' },
  heroText: { position: 'absolute', left: 18, right: 18, bottom: 16 },
  // a solid orange pill, white letters: pale orange text was lost on a bright sky even with a shadow (QA 12 Dec 2026)
  kicker: { alignSelf: 'flex-start', color: '#FFFFFF', backgroundColor: '#E8501A', borderRadius: 999, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 3, fontSize: 12, fontWeight: '900', letterSpacing: 1.4 },
  heroTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '900', letterSpacing: -0.5, marginTop: 2 },
  heroRoadRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  heroRoad: { color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: '700', flexShrink: 1 },
  heroCredit: { position: 'absolute', top: 8, right: 10, maxWidth: '80%', color: 'rgba(255,255,255,0.78)', fontSize: 10.5, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  loading: { position: 'absolute', top: 12, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(15,43,51,0.88)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  loadingText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  wholeRoute: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(15,43,51,0.88)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  wholeRouteText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  sheet: { flex: 1, paddingHorizontal: 16 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sheetTitle: { fontSize: 24, fontWeight: '900', letterSpacing: -0.4, flex: 1 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 17, paddingVertical: 12 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  resultIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  resultPhoto: { width: 44, height: 44, borderRadius: 12 },
  resultName: { fontSize: 17, fontWeight: '800' },
  resultSub: { fontSize: 14, marginTop: 1 },
  noResults: { fontSize: 15, lineHeight: 21, paddingVertical: 16 },
});
