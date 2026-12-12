/**
 * Book-mode trip journal (foldables held open like a book: iPhone Duo, Pixel Fold, Galaxy Z Fold).
 * One day of the trip across two pages: the left page is the day's plan (date, where you sleep with its photo, brand
 * logo and StayOdds %, the flights and transfers that day, check in and check out), the right page is that day's map,
 * framed on the day's stops. Swipe, or tap the arrows, and both pages turn together a day at a time.
 * Nothing sits in the crease: each page stops foldGap/2 short of the middle of the window, where the hinge is.
 */
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useFoldablePosture, useRailInsets } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import { addDaysIso, baseHotelId, TRANSPORT_MODES, type ScheduledStop, type TransportLeg } from '../lib/tripExport';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { AirlineBadge } from './AirlineBadge';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { TripRouteMap, type TripJourney } from './TripRouteMap';

const ORANGE = '#E8501A';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

type DayLeg = { id: string; leg: TransportLeg; from?: Hotel; to?: Hotel };
type Day = {
  date: string;
  /** where you sleep tonight */
  night?: ScheduledStop;
  checkOut?: ScheduledStop;
  checkIns: ScheduledStop[];
  legs: DayLeg[];
  /** journey id prefixes drawn on this day's map ('arrive', 'leg0', 'depart') */
  journeyKeys: string[];
  mapStops: Hotel[];
};

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const longDate = (iso: string) => {
  try {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  } catch {
    return iso;
  }
};
const shortDay = (iso: string) => {
  try {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  } catch {
    return iso;
  }
};

/** Every day of the trip, from the flight out (or first check-in) to the flight home (or last check-out). */
function buildDays(schedule: ScheduledStop[], arrivalLeg?: TransportLeg, departureLeg?: TransportLeg, legsBetween: (TransportLeg | undefined)[] = []): Day[] {
  if (!schedule.length) return [];
  const firstIn = schedule[0].checkIn;
  const lastOut = schedule[schedule.length - 1].checkOut;
  const arrDate = arrivalLeg?.date && ISO.test(arrivalLeg.date) ? arrivalLeg.date : firstIn;
  const depDate = departureLeg?.date && ISO.test(departureLeg.date) ? departureLeg.date : lastOut;
  const start = arrDate < firstIn ? arrDate : firstIn;
  const end = depDate > lastOut ? depDate : lastOut;
  const days: Day[] = [];
  for (let d = start, n = 0; d <= end && n < 90; d = addDaysIso(d, 1), n++) {
    const night = schedule.find((s) => s.checkIn <= d && d < s.checkOut);
    const checkOut = schedule.find((s) => s.checkOut === d);
    const checkIns = schedule.filter((s) => s.checkIn === d);
    const legs: DayLeg[] = [];
    if (arrivalLeg && arrDate === d) legs.push({ id: 'arrive', leg: arrivalLeg, to: schedule[0].hotel });
    legsBetween.forEach((leg, i) => {
      if (!leg) return;
      const on = leg.date && ISO.test(leg.date) ? leg.date : schedule[i].checkOut;
      if (on === d) legs.push({ id: `leg${i}`, leg, from: schedule[i].hotel, to: schedule[i + 1]?.hotel });
    });
    if (departureLeg && depDate === d) legs.push({ id: 'depart', leg: departureLeg, from: schedule[schedule.length - 1].hotel });
    legs.sort((a, b) => (a.leg.departTime || '99').localeCompare(b.leg.departTime || '99'));
    const journeyKeys = legs.map((l) => l.id);
    // no flight typed in yet: the likely route home / out is still that day's journey
    if (d === start && !arrivalLeg) journeyKeys.push('arrive');
    if (d === end && !departureLeg) journeyKeys.push('depart');
    const seen = new Set<string>();
    const mapStops = [checkOut?.hotel, ...legs.map((l) => l.from), night?.hotel, ...checkIns.map((s) => s.hotel), ...legs.map((l) => l.to)].filter((h): h is Hotel => {
      if (!h || seen.has(h.id)) return false;
      seen.add(h.id);
      return true;
    });
    // before the first check-in (an overnight flight): look ahead to the first hotel
    if (!mapStops.length) mapStops.push(schedule.find((s) => s.checkIn > d)?.hotel || schedule[schedule.length - 1].hotel);
    days.push({ date: d, night, checkOut, checkIns, legs, journeyKeys, mapStops });
  }
  return days;
}

export function TripBookView({
  tripName,
  schedule,
  arrivalLeg,
  departureLeg,
  legsBetween,
  journeys,
  onOpenHotel,
  onClose,
}: {
  tripName: string;
  schedule: ScheduledStop[];
  arrivalLeg?: TransportLeg;
  departureLeg?: TransportLeg;
  /** legsBetween[i] = the flight / transfer from stop i to stop i + 1 */
  legsBetween: (TransportLeg | undefined)[];
  /** the trip map's journeys (TripsBuilderScreen's tripJourneys); each day shows its own */
  journeys: TripJourney[];
  onOpenHotel: (h: Hotel) => void;
  /** back to the full trip planner (until the phone is folded again) */
  onClose?: () => void;
}) {
  const { colors, isDark } = useThemeColors();
  const { width: W, height: H } = useWindowDimensions();
  const { foldGap, safeEdges } = useFoldablePosture();
  const days = useMemo(() => buildDays(schedule, arrivalLeg, departureLeg, legsBetween), [schedule, arrivalLeg, departureLeg, legsBetween]);

  // open on today when the trip is under way, else on day one
  const [idx, setIdx] = useState(() => Math.max(0, days.findIndex((d) => d.date === todayIso())));
  useEffect(() => {
    if (idx > days.length - 1) setIdx(Math.max(0, days.length - 1));
  }, [days.length, idx]);
  const day = days[Math.min(idx, days.length - 1)];

  // page geometry: the hinge is the middle of the window; each page keeps half the fold gap clear of it
  const edge = 12;
  const top = safeEdges.top + 10;
  const bottom = safeEdges.bottom + 10;
  const mid = W / 2;
  const gap = Math.max(foldGap, 24) / 2;
  // Android's floating tab rail sits over the left edge of an open foldable: the left page starts clear of it (12 Dec,
  // Pixel Fold held like a book had the rail over the day's first lines). iOS has no rail, so this is safeEdges.left there.
  const rail = useRailInsets();
  const leftX = Math.max(safeEdges.left, rail.left) + edge;
  const leftW = Math.max(200, mid - gap - leftX);
  const rightX = mid + gap;
  const rightW = Math.max(200, W - safeEdges.right - edge - rightX);
  const pageH = Math.max(260, H - top - bottom);

  // page turn: the leading page swings about the spine to 90°, the day changes, the other page lands from 90°
  const leftTurn = useRef(new Animated.Value(0)).current;
  const rightTurn = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  const idxRef = useRef(idx);
  idxRef.current = idx;
  const turn = (dir: 1 | -1) => {
    const next = idxRef.current + dir;
    if (busy.current || next < 0 || next >= days.length) return;
    busy.current = true;
    lightImpact();
    const lead = dir === 1 ? rightTurn : leftTurn;
    const land = dir === 1 ? leftTurn : rightTurn;
    Animated.timing(lead, { toValue: 1, duration: 190, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      setIdx(next);
      lead.setValue(0);
      land.setValue(1);
      Animated.timing(land, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
        busy.current = false;
      });
    });
  };
  const turnRef = useRef(turn);
  turnRef.current = turn;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -40 || g.vx < -0.4) turnRef.current(1);
          else if (g.dx > 40 || g.vx > 0.4) turnRef.current(-1);
        },
      }),
    []
  );

  if (!day) return null;

  // left page turns about its right edge (the spine), the right page about its left edge
  const leftStyle = {
    transformOrigin: 'right center',
    transform: [{ perspective: 1400 }, { rotateY: leftTurn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }],
  } as const;
  const rightStyle = {
    transformOrigin: 'left center',
    transform: [{ perspective: 1400 }, { rotateY: rightTurn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-90deg'] }) }],
  } as const;
  const leftShade = leftTurn.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] });
  const rightShade = rightTurn.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] });

  const paper = isDark ? colors.bgWhite : '#FFFDF9';
  const pageBorder = isDark ? colors.border : '#EADFD2';
  const ink = colors.inkPrimary;
  const sub = colors.inkSecondary;
  const muted = colors.inkMuted;
  const hero = day.night || day.checkOut || day.checkIns[0];
  const heroIsCheckIn = Boolean(day.night && day.checkIns.includes(day.night));
  const heroLabel = day.night
    ? heroIsCheckIn
      ? t('Check in tonight')
      : t('Night {0} of {1}', { 0: Math.round((Date.parse(day.date) - Date.parse(day.night.checkIn)) / 86400000) + 1, 1: day.night.nights })
    : day.checkOut
      ? t('Check out today')
      : t('Tonight');
  const dayJourneys = journeys.filter((j) => day.journeyKeys.some((k) => j.id.startsWith(`${k}:`)));
  const prev = days[idx - 1];
  const next = days[idx + 1];

  const legRow = (l: DayLeg) => {
    const m = TRANSPORT_MODES.find((x) => x.key === l.leg.mode);
    const air = l.leg.mode === 'flight' || l.leg.mode === 'seaplane';
    const route = l.leg.fromCode && l.leg.toCode ? `${l.leg.fromCode} → ${l.leg.toCode}` : [l.from?.location, l.to?.location].filter(Boolean).join(' → ');
    const times = l.leg.departTime ? `${l.leg.departTime}${l.leg.arriveTime ? ` → ${l.leg.arriveTime}` : ''}` : null;
    const title = l.id === 'arrive' ? t('Getting there') : l.id === 'depart' ? t('Going home') : t(m?.label || 'Transfer');
    return (
      <View key={l.id} style={s.row}>
        <View style={[s.rowIcon, { backgroundColor: air ? '#0B3B5C' : colors.accentSoft }]}>
          <Ionicons name={(m?.icon as keyof typeof Ionicons.glyphMap) || 'car-outline'} size={18} color={air ? '#FFFFFF' : colors.accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={[s.rowTitle, { color: ink }]} numberOfLines={1}>
              {title}
            </Text>
            {air ? <AirlineBadge carrier={l.leg.carrier} height={22} /> : null}
          </View>
          <Text style={[s.rowSub, { color: sub }]} numberOfLines={2}>
            {[l.leg.carrier, route, times].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
    );
  };
  const hotelRow = (st: ScheduledStop, kind: 'in' | 'out') => (
    <Pressable key={`${kind}:${st.hotel.id}`} style={s.row} onPress={() => onOpenHotel(st.hotel)} accessibilityRole="button">
      <View style={[s.rowIcon, { backgroundColor: kind === 'in' ? '#E7F6EF' : '#FDEDE5' }]}>
        <Ionicons name={kind === 'in' ? 'log-in-outline' : 'log-out-outline'} size={18} color={kind === 'in' ? '#0F7A5C' : ORANGE} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={[s.rowTitle, { color: ink }]}>{kind === 'in' ? t('Check in') : t('Check out')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <BrandPlate brand={st.hotel.brand} hotelId={baseHotelId(st.hotel.id)} height={14} maxWidth={70} style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: pageBorder }} />
          <Text style={[s.rowSub, { color: sub, flex: 1 }]} numberOfLines={1}>
            {st.hotel.name}
          </Text>
        </View>
      </View>
    </Pressable>
  );

  const quiet = !day.legs.length && !day.checkIns.length && !day.checkOut;
  const odds = hero ? computeStayOdds(hero.hotel).greatStayOdds : null;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? colors.bgCanvas : '#EFE6DA' }]} {...pan.panHandlers}>
      {/* LEFT PAGE: the day's plan */}
      <Animated.View style={[s.page, { left: leftX, top, width: leftW, height: pageH, backgroundColor: paper, borderColor: pageBorder, borderTopRightRadius: 6, borderBottomRightRadius: 6 }, leftStyle]}>
        {/* the photo grows to fill the page, so a quiet day isn't a card and a blank page (Oliver 11 Dec) */}
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 56 + 10, gap: 14, flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[s.kicker, { color: ORANGE, flex: 1 }]} numberOfLines={1}>
              {t('Day {0} of {1}', { 0: idx + 1, 1: days.length }).toUpperCase()} · {tripName.toUpperCase()}
            </Text>
            {onClose ? (
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Show the full trip')} style={[s.closeBtn, { borderColor: pageBorder }]}>
                <Ionicons name="list-outline" size={16} color={sub} />
                <Text style={{ color: sub, fontSize: 13, fontWeight: '800' }}>{t('Full trip')}</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={[s.date, { color: ink }]}>{longDate(day.date)}</Text>

          {hero ? (
            <Pressable onPress={() => onOpenHotel(hero.hotel)} accessibilityRole="button" accessibilityLabel={hero.hotel.name} style={[s.hero, { flexGrow: 1, maxHeight: Math.max(210, pageH * 0.78) }]}>
              <Image source={resolveHotelPhotoSource(baseHotelId(hero.hotel.id), hero.hotel.thumbnail) as never} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
              <SmoothShade stops={[[0, 0.45], [0.3, 0.1], [0.55, 0.15], [1, 0.85]]} />
              <View style={s.heroTop}>
                <BrandPlate brand={hero.hotel.brand} hotelId={baseHotelId(hero.hotel.id)} height={18} maxWidth={110} />
                {odds != null ? (
                  <View style={s.oddsPill}>
                    <Text style={s.oddsNum}>{odds}%</Text>
                    <Text style={s.oddsLbl}>STAYODDS</Text>
                  </View>
                ) : null}
              </View>
              <View style={s.heroBottom}>
                <Text style={s.heroKicker}>{heroLabel.toUpperCase()}</Text>
                <Text style={s.heroName} numberOfLines={2}>
                  {hero.hotel.name}
                </Text>
                <Text style={s.heroWhere} numberOfLines={1}>
                  {[hero.hotel.location, hero.hotel.country].filter(Boolean).join(', ')}
                </Text>
              </View>
            </Pressable>
          ) : (
            <View style={[s.travelDay, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="airplane" size={22} color={colors.accent} />
              <Text style={[s.rowTitle, { color: ink, flex: 1 }]}>{t('A travel day')}</Text>
            </View>
          )}

          {day.checkOut && day.checkOut !== hero ? hotelRow(day.checkOut, 'out') : null}
          {day.legs.map(legRow)}
          {day.checkIns.filter((st) => !(heroIsCheckIn && st === hero)).map((st) => hotelRow(st, 'in'))}
          {quiet && hero ? (
            <Text style={[s.quiet, { color: sub }]}>{t('Nothing booked to move today. A whole day to enjoy {0}.', { 0: hero.hotel.location || hero.hotel.name })}</Text>
          ) : null}
        </ScrollView>
        {/* foot of the page: back a day, and the page number like a real book */}
        <View style={[s.foot, { borderTopColor: pageBorder, backgroundColor: paper }]}>
          {prev ? (
            <Pressable onPress={() => turn(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Previous day')} style={s.footBtn}>
              <Ionicons name="chevron-back" size={20} color={ORANGE} />
              <Text style={[s.footTxt, { color: ink }]}>{shortDay(prev.date)}</Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Text style={[s.pageNo, { color: muted }]}>{idx * 2 + 1}</Text>
        </View>
        {/* the spine's soft shadow on the inside edge */}
        <View pointerEvents="none" style={[s.spineL, { backgroundColor: isDark ? 'rgba(0,0,0,0.25)' : 'rgba(90,60,30,0.07)' }]} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: leftShade }]} />
      </Animated.View>

      {/* RIGHT PAGE: the day's map */}
      <Animated.View style={[s.page, { left: rightX, top, width: rightW, height: pageH, backgroundColor: paper, borderColor: pageBorder, borderTopLeftRadius: 6, borderBottomLeftRadius: 6 }, rightStyle]}>
        <View style={{ flex: 1, margin: 10, marginBottom: 0, borderRadius: 16, overflow: 'hidden', backgroundColor: '#0B1A20' }}>
          <TripRouteMap
            stops={day.mapStops}
            journeys={dayJourneys}
            totalNights={day.night ? 1 : 0}
            estimatedTotal={null}
            avgOdds={null}
            height={pageH - 10 - 56}
            logoPins
            fitView
            noFlightNote
            onSelectStop={onOpenHotel}
          />
          <View pointerEvents="none" style={s.mapTag}>
            <Ionicons name="map-outline" size={14} color="#FFFFFF" />
            <Text style={s.mapTagTxt} numberOfLines={1}>
              {shortDay(day.date)}
              {hero?.hotel.location ? ` · ${hero.hotel.location}` : ''}
            </Text>
          </View>
        </View>
        <View style={[s.foot, { borderTopColor: pageBorder, backgroundColor: paper }]}>
          <Text style={[s.pageNo, { color: muted }]}>{idx * 2 + 2}</Text>
          {next ? (
            <Pressable onPress={() => turn(1)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Next day')} style={s.footBtn}>
              <Text style={[s.footTxt, { color: ink }]}>{shortDay(next.date)}</Text>
              <Ionicons name="chevron-forward" size={20} color={ORANGE} />
            </Pressable>
          ) : (
            <Text style={[s.footTxt, { color: muted }]}>{t('The end of the trip')}</Text>
          )}
        </View>
        <View pointerEvents="none" style={[s.spineR, { backgroundColor: isDark ? 'rgba(0,0,0,0.25)' : 'rgba(90,60,30,0.07)' }]} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: rightShade }]} />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  page: {
    position: 'absolute',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
    shadowColor: '#3A2A1A',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  kicker: { fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  date: { fontSize: 30, fontWeight: '900', letterSpacing: -0.6, lineHeight: 36, marginTop: -6 },
  closeBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  hero: { minHeight: 210, borderRadius: 18, overflow: 'hidden', backgroundColor: '#1D1916' },
  heroTop: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  oddsPill: { backgroundColor: 'rgba(20,16,12,0.72)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center' },
  oddsNum: { color: '#FF8B5E', fontSize: 24, fontWeight: '900', letterSpacing: -0.5, lineHeight: 27 },
  oddsLbl: { color: '#FFD9C7', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  heroBottom: { position: 'absolute', left: 14, right: 14, bottom: 12, gap: 2 },
  heroKicker: { color: '#FFB38F', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  heroName: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', lineHeight: 27 },
  heroWhere: { color: '#F4EDE3', fontSize: 15, fontWeight: '700' },
  travelDay: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 17, fontWeight: '800' },
  rowSub: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  quiet: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 56, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  footBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8 },
  footTxt: { fontSize: 16, fontWeight: '800' },
  pageNo: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  spineL: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 14 },
  spineR: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 14 },
  mapTag: { position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(11,26,32,0.78)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, maxWidth: '55%' },
  mapTagTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
