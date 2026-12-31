/**
 * Book-mode trip journal (foldables held open like a book: iPhone Duo, Pixel Fold, Galaxy Z Fold).
 * One day of the trip across two pages: the left page is the day's plan (date, where you sleep with its photo, brand
 * logo and StayOdds %, the flights and transfers that day, check in and check out), the right page is that day's map,
 * framed on the day's stops. Under the hotel sit the day's plans (lib/dayPlans: sights, tables, tours, each with an
 * optional time and place), numbered in time order, with an Add to this day button; the example trip carries example plans. Swipe, or tap the arrows, and both pages turn together a day at a time.
 * Nothing sits in the crease: each page stops foldGap/2 short of the middle of the window, where the hinge is.
 */
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, PanResponder, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { chooseTransfer, openDirections } from '../lib/directions';
import { airportByCode } from '../lib/airports';
import { placesAround, type AroundPlace } from '../lib/aroundYou';
import { findAddress } from '../lib/travelExtras';
import { newPlanId, normaliseTime, sortPlans, useDayPlans, type DayPlan } from '../lib/dayPlans';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useFoldablePosture, useRailInsets } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import { addDaysIso, baseHotelId, legFlights, TRANSPORT_MODES, type ScheduledStop, type TransportLeg } from '../lib/tripExport';
import { cornersInset } from '../lib/floatBox';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { AirlineBadge } from './AirlineBadge';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { TripRouteMap, type TripJourney } from './TripRouteMap';
import { useClearMapInset } from './map/useClearMapInset';
import { router } from 'expo-router';
import { SHOWCASE_ID } from '../lib/demoTrip';
import { setJournalExampleFrom, useJournalExampleFrom } from '../lib/journalMode';
import { FullMap, MapSizeButton } from './map/FullMap';
import { BoardsJournalSwitch, useFoldedNow } from './BoardsJournalSwitch';
import { closeUnlessTyping } from '../lib/tapAway';

/** a day's plans are lettered A, B, C: the trip's stops (hotels) already use 1, 2, 3 on the same map (Oliver 18 Dec) */
const planLetter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));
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
  const depChain = legFlights(departureLeg);
  const depLast = depChain[depChain.length - 1];
  // the journey home ends on its last flight's day (a connection the morning after still shows)
  const depDate = depLast?.date && ISO.test(depLast.date) ? depLast.date : lastOut;
  const on = (leg: TransportLeg, fallback: string) => (leg.date && ISO.test(leg.date) ? leg.date : fallback);
  const start = arrDate < firstIn ? arrDate : firstIn;
  const end = depDate > lastOut ? depDate : lastOut;
  const days: Day[] = [];
  for (let d = start, n = 0; d <= end && n < 90; d = addDaysIso(d, 1), n++) {
    const night = schedule.find((s) => s.checkIn <= d && d < s.checkOut);
    const checkOut = schedule.find((s) => s.checkOut === d);
    const checkIns = schedule.filter((s) => s.checkIn === d);
    const legs: DayLeg[] = [];
    // every flight of a journey on its own day (connections too: TOS to WAW, then WAW to LHR)
    legFlights(arrivalLeg).forEach((leg, j, all) => {
      if (on(leg, firstIn) === d) legs.push({ id: j ? `arrive#${j}` : 'arrive', leg, to: j === all.length - 1 ? schedule[0].hotel : undefined });
    });
    legsBetween.forEach((l, i) => {
      legFlights(l).forEach((leg, j, all) => {
        if (on(leg, schedule[i].checkOut) === d) legs.push({ id: j ? `leg${i}#${j}` : `leg${i}`, leg, from: j === 0 ? schedule[i].hotel : undefined, to: j === all.length - 1 ? schedule[i + 1]?.hotel : undefined });
      });
    });
    depChain.forEach((leg, j) => {
      if (on(leg, lastOut) === d) legs.push({ id: j ? `depart#${j}` : 'depart', leg, from: j === 0 ? schedule[schedule.length - 1].hotel : undefined });
    });
    legs.sort((a, b) => (a.leg.departTime || '99').localeCompare(b.leg.departTime || '99'));
    const journeyKeys = [...new Set(legs.map((l) => l.id.split('#')[0]))];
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
  tripId,
  tripName,
  schedule,
  arrivalLeg,
  departureLeg,
  legsBetween,
  journeys,
  onOpenHotel,
  onClose,
}: {
  /** the trip's id: its day plans are kept under it */
  tripId?: string;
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
  // the Trips screen underneath keeps the shared Apple-map insets for its sheet and side panel: the page's own map has
  // nothing over it, so they're cleared while the journal is open. Kept, they pushed the day's plans out of the frame and
  // stretched Apple's Legal mark into a smeared stripe bottom left (Oliver's Duo, book posture, 12 Dec)
  useClearMapInset(true);
  const { width: W, height: H } = useWindowDimensions();
  const { foldGap, safeEdges } = useFoldablePosture();
  // folded (book or tent): the Boards | Journal switch, top left
  const foldedNow = useFoldedNow();
  // "See an example": the example trip's journal, then back to the trip you came from (its plans are never copied)
  const exampleFrom = useJournalExampleFrom();
  const showingExample = tripId === SHOWCASE_ID && exampleFrom != null && exampleFrom !== SHOWCASE_ID;
  const days = useMemo(() => buildDays(schedule, arrivalLeg, departureLeg, legsBetween), [schedule, arrivalLeg, departureLeg, legsBetween]);

  // open on today when the trip is under way, else on day one
  const [idx, setIdx] = useState(() => Math.max(0, days.findIndex((d) => d.date === todayIso())));
  // again when the journal is given another trip, or its dates arrive after it opened: it stayed on day one while today was
  // day three (half-open Duo, 31 Dec 2026)
  const book = `${tripId ?? ''}|${days[0]?.date ?? ''}`;
  const [shownBook, setShownBook] = useState(book);
  if (shownBook !== book) {
    setShownBook(book);
    setIdx(Math.max(0, days.findIndex((d) => d.date === todayIso())));
  }
  useEffect(() => {
    if (idx > days.length - 1) setIdx(Math.max(0, days.length - 1));
  }, [days.length, idx]);
  const day = days[Math.min(idx, days.length - 1)];

  // the day's plans (sights, tables, tours): added here, kept on the phone (lib/dayPlans)
  const { plans, save: savePlans } = useDayPlans(tripId);
  const [editor, setEditor] = useState<{ id?: string; date: string; title: string; time: string; place?: DayPlan['place']; demo?: boolean } | null>(null);
  const [timeBad, setTimeBad] = useState(false);
  const [mapFull, setMapFull] = useState(false);
  const [undo, setUndo] = useState<{ label: string; run: () => void } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);
  const offerUndo = (label: string, run: () => void) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo({ label, run });
    undoTimer.current = setTimeout(() => setUndo(null), 10000);
  };
  // places near tonight's hotel to pick from (Wikipedia's free list, the same one Around you uses)
  const [near, setNear] = useState<{ key: string; list: AroundPlace[]; loading: boolean }>({ key: '', list: [], loading: false });
  // "Add an address" (Oliver 18 Dec): type any address or place and pick the match, so it goes on the map
  const [addr, setAddr] = useState<{ q: string; list: { name: string; address: string; lat: number; lng: number }[]; loading: boolean; none: boolean }>({ q: '', list: [], loading: false, none: false });
  const searchAddress = () => {
    const q = addr.q.trim();
    if (q.length < 3) return;
    lightImpact();
    setAddr({ ...addr, loading: true, none: false, list: [] });
    void findAddress(q, nearHotel && Number.isFinite(nearHotel.lat) ? { lat: nearHotel.lat, lng: nearHotel.lng } : undefined).then((list) => setAddr((a) => ({ ...a, list, loading: false, none: !list.length })));
  };

  // page geometry: the hinge is the middle of the window; each page keeps half the fold gap clear of it
  const edge = 12;
  // a standard iPhone has the menu and YouTube buttons floating across the top: the page starts below them
  const top = safeEdges.top + (Platform.OS === 'ios' && safeEdges.top > 40 && W < 600 ? 60 : 10);
  const bottom = safeEdges.bottom + 10;
  const mid = W / 2;
  const gap = Math.max(foldGap, 24) / 2;
  // Android's floating tab rail sits over the left edge of an open foldable: the left page starts clear of it (12 Dec,
  // Pixel Fold held like a book had the rail over the day's first lines). iOS has no rail, so this is safeEdges.left there.
  const rail = useRailInsets();
  const leftX = Math.max(safeEdges.left, rail.left) + edge;
  // two pages need two pages' room: on a phone, or a folding phone shut, they came out as two slivers with the text one
  // letter wide and the map under the buttons (Oliver, 28 Dec 2026: "horrible"). There it is one page, its map in the day.
  const single = W - leftX - Math.max(safeEdges.right, rail.right) < 600;
  const leftW = single ? W - leftX - Math.max(safeEdges.right, rail.right) - edge : Math.max(200, mid - gap - leftX);
  const rightX = mid + gap;
  const rightW = Math.max(200, W - safeEdges.right - edge - rightX);
  const pageH = Math.max(260, H - top - bottom);
  // the example trip's journal, from any trip (Oliver 12 Dec: "There's no demo journey, so I wanted to use it in the
  // book mode"); its plans are only shown, never copied into this trip
  const seeExample = () => {
    if (!tripId) return;
    lightImpact();
    setJournalExampleFrom(tripId);
    router.setParams({ trip: SHOWCASE_ID } as never);
  };

  // page turn: the leading page swings about the spine to 90°, the day changes, the other page lands from 90°
  const leftTurn = useRef(new Animated.Value(0)).current;
  const rightTurn = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  // the pages carry their 3D turn only while turning: a perspective transform left on the page (even at 0°) made MapKit
  // draw the day map's labels as tall smeared strips (Oliver's Duo held like a book, 12 Dec)
  const [turning, setTurning] = useState(false);
  const idxRef = useRef(idx);
  idxRef.current = idx;
  const turn = (dir: 1 | -1) => {
    const next = idxRef.current + dir;
    if (busy.current || next < 0 || next >= days.length) return;
    busy.current = true;
    setTurning(true);
    lightImpact();
    const lead = single || dir !== 1 ? leftTurn : rightTurn;
    const land = single || dir === 1 ? leftTurn : rightTurn;
    Animated.timing(lead, { toValue: 1, duration: 190, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      setIdx(next);
      lead.setValue(0);
      land.setValue(1);
      Animated.timing(land, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
        busy.current = false;
        setTurning(false);
      });
    });
  };
  // no page turns while a plan is being typed
  const editorOpen = useRef(false);
  editorOpen.current = Boolean(editor);
  const turnRef = useRef(turn);
  turnRef.current = turn;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => !editorOpen.current && Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -40 || g.vx < -0.4) turnRef.current(1);
          else if (g.dx > 40 || g.vx > 0.4) turnRef.current(-1);
        },
      }),
    []
  );

  const stay = day ? day.night || day.checkOut || day.checkIns[0] : undefined;
  const nearHotel = stay?.hotel;
  const nearKey = nearHotel && Number.isFinite(nearHotel.lat) && Number.isFinite(nearHotel.lng) ? `${nearHotel.lat.toFixed(2)},${nearHotel.lng.toFixed(2)}` : '';
  useEffect(() => {
    if (!editor || !nearHotel || !nearKey || near.key === nearKey) return;
    let live = true;
    setNear({ key: nearKey, list: [], loading: true });
    placesAround({ lat: nearHotel.lat, lng: nearHotel.lng }, 10)
      .then((list) => live && setNear({ key: nearKey, list, loading: false }))
      .catch(() => live && setNear({ key: nearKey, list: [], loading: false }));
    return () => {
      live = false;
    };
  }, [Boolean(editor), nearKey]);

  if (!day) return null;

  const dayPlans = sortPlans(plans.filter((p) => p.date === day.date));
  const openAdd = () => {
    lightImpact();
    setTimeBad(false);
    setEditor({ date: day.date, title: '', time: '' });
  };
  const openEdit = (p: DayPlan) => {
    setTimeBad(false);
    setEditor({ id: p.id, date: p.date, title: p.title, time: p.time || '', place: p.place, demo: p.demo });
  };
  const saveEditor = () => {
    if (!editor) return;
    const title = editor.title.trim() || editor.place?.name || '';
    if (!title) return;
    const time = editor.time.trim() ? normaliseTime(editor.time) : null;
    if (editor.time.trim() && !time) {
      setTimeBad(true);
      return;
    }
    const plan: DayPlan = { id: editor.id || newPlanId(), date: editor.date, title, ...(time ? { time } : {}), ...(editor.place ? { place: editor.place } : {}) };
    // an example you change becomes your own plan
    const next = editor.id ? plans.map((p) => (p.id === editor.id ? plan : p)) : [...plans, plan];
    savePlans(next);
    setEditor(null);
  };
  const removePlan = (p: DayPlan) => {
    const before = plans;
    lightImpact();
    savePlans(plans.filter((x) => x.id !== p.id));
    setEditor(null);
    offerUndo(t('{name} removed', { name: p.title }), () => savePlans(before));
  };

  // left page turns about its right edge (the spine), the right page about its left edge
  const leftStyle = !turning ? null : {
    transformOrigin: single ? 'left center' : 'right center',
    transform: [{ perspective: 1400 }, { rotateY: leftTurn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }],
  } as const;
  const rightStyle = !turning ? null : {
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
    const title = l.id.includes('#') ? t('Connecting flight') : l.id === 'arrive' ? t('Getting there') : l.id === 'depart' ? t('Going home') : t(m?.label || 'Transfer');
    // the airport and the hotel are two places: a button for the trip between them, by public transport or car
    // (Oliver 18 Dec, Tromsø: the map had them on top of each other)
    const airJ = journeys.find((j) => j.id === `${l.id}:air`);
    const geoH = (h?: Hotel) => (h && Number.isFinite(h.lat as number) && Number.isFinite(h.lng as number) ? { lat: h.lat as number, lng: h.lng as number, name: h.name, label: h.name } : null);
    const apOf = (code?: string | null) => {
      const a = airportByCode(code);
      return a ? { lat: a.lat, lng: a.lng, name: `${a.code} ${t('Airport')}`, label: `${t('Airport')} ${a.code}` } : null;
    };
    const arrAp = air ? apOf(l.leg.toCode || airJ?.to.code) : null;
    const depAp = air ? apOf(l.leg.fromCode || airJ?.from.code) : null;
    const hIn = geoH(l.to);
    const hOut = geoH(l.from);
    const transfer =
      arrAp && hIn
        ? { from: arrAp, to: hIn, label: t('Airport to {hotel}', { hotel: hIn.name }) }
        : depAp && hOut
          ? { from: hOut, to: depAp, label: t('{hotel} to the airport', { hotel: hOut.name }) }
          : null;
    // a flight opens its details, like every flight card in a trip (Oliver 19 Dec)
    const openFlight = air && l.leg.carrier ? () => {
      lightImpact();
      router.push({ pathname: '/flights', params: { carrier: l.leg.carrier || '', date: l.leg.date || '' } } as never);
    } : undefined;
    return (
      <Pressable key={l.id} style={s.row} onPress={openFlight} disabled={!openFlight} accessibilityRole={openFlight ? 'button' : undefined} accessibilityHint={openFlight ? t('Opens the flight details') : undefined}>
        <View style={[s.rowIcon, { backgroundColor: air ? '#0B3B5C' : colors.accentSoft }]}>
          <Ionicons name={(m?.icon as keyof typeof Ionicons.glyphMap) || 'car-outline'} size={18} color={air ? '#FFFFFF' : colors.accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={[s.rowTitle, { color: ink }]}>
              {title}
            </Text>
            {air ? <AirlineBadge carrier={l.leg.carrier} height={22} /> : null}
          </View>
          <Text style={[s.rowSub, { color: sub }]}>
            {[l.leg.carrier, route, times].filter(Boolean).join(' · ')}
          </Text>
          {transfer ? (
            <Pressable
              onPress={() => {
                lightImpact();
                chooseTransfer(transfer.from, transfer.to, t, (a, b, c) => Alert.alert(a, b, c));
              }}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.accentSoft }}
            >
              <Ionicons name="bus-outline" size={15} color={colors.accent} />
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{transfer.label}</Text>
            </Pressable>
          ) : null}
        </View>
        {openFlight ? <Ionicons name="chevron-forward" size={16} color={sub} style={{ alignSelf: 'center' }} /> : null}
      </Pressable>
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

  const mapName = `${shortDay(day.date)}${hero?.hotel.location ? ` · ${hero.hotel.location.split(',').pop()?.trim()}` : ''}`;
  // one map at a time: the page's own goes while it is open across the whole screen
  const dayMap = (h: number, full = false) =>
    turning || (mapFull && !full) ? null : (
          <TripRouteMap
            key={`day-map:${day.date}${full ? ':full' : ''}`}
            stops={day.mapStops}
            journeys={dayJourneys}
            totalNights={day.night ? 1 : 0}
            estimatedTotal={null}
            avgOdds={null}
            height={h}
            logoPins
            fitView
            noFlightNote
            onSelectStop={(x) => { setMapFull(false); onOpenHotel(x); }}
            onTapMap={full ? undefined : () => setMapFull(true)}
            // the day's plans with a place, numbered as in the list on the left
            planPins={dayPlans.flatMap((p, i) => (p.place && typeof p.place.lat === 'number' && typeof p.place.lng === 'number' ? [{ id: p.id, num: i + 1, label: planLetter(i), lat: p.place.lat, lng: p.place.lng, title: p.title }] : []))}
          />
    );

  const quiet = !day.legs.length && !day.checkIns.length && !day.checkOut;
  const odds = hero ? computeStayOdds(hero.hotel).greatStayOdds : null;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? colors.bgCanvas : '#EFE6DA' }]} {...pan.panHandlers}>
      {/* LEFT PAGE: the day's plan */}
      <Animated.View style={[s.page, { left: leftX, top, width: leftW, height: pageH, backgroundColor: paper, borderColor: pageBorder }, top <= 16 && leftX <= 16 ? cornersInset(top, 'topLeft') : null, single ? null : { borderTopRightRadius: 6, borderBottomRightRadius: 6 }, leftStyle]}>
        {/* the photo grows to fill the page, so a quiet day isn't a card and a blank page (Oliver 11 Dec) */}
        <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 18, paddingBottom: 56 + 10, gap: 14, flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          {/* top left, as on every folded screen: the Boards | Journal switch (Oliver's Duo 12 Dec: "I'm a bit unsure of how
              we swap between the different modes"); top right: an example journal any time, and the full trip */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8, rowGap: 8 }}>
            {foldedNow ? (
              <BoardsJournalSwitch value="journal" tone={isDark ? 'dark' : 'light'} />
            ) : (
              <Text style={[s.kicker, { color: ORANGE, flex: 1, minWidth: 160 }]} numberOfLines={2}>
                {t('Day {0} of {1}', { 0: idx + 1, 1: days.length }).toUpperCase()} · {tripName.toUpperCase()}
              </Text>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
              {showingExample ? <Text style={[s.exampleTag, { color: sub, borderColor: pageBorder }]}>{t('Example')}</Text> : null}
              {!showingExample && plans.length > 0 && tripId && tripId !== SHOWCASE_ID ? (
                <Pressable onPress={seeExample} hitSlop={8} accessibilityRole="button" style={[s.closeBtn, { borderColor: pageBorder }]}>
                  <Ionicons name="sparkles-outline" size={15} color={ORANGE} />
                  <Text style={{ color: ORANGE, fontSize: 13, fontWeight: '800' }}>{t('See an example')}</Text>
                </Pressable>
              ) : null}
              {onClose ? (
                <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Show the full trip')} style={[s.closeBtn, { borderColor: pageBorder }]}>
                  <Ionicons name="list-outline" size={16} color={sub} />
                  <Text style={{ color: sub, fontSize: 13, fontWeight: '800' }}>{t('Full trip')}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          {foldedNow ? (
            <Text style={[s.kicker, { color: ORANGE }]} numberOfLines={2}>
              {t('Day {0} of {1}', { 0: idx + 1, 1: days.length }).toUpperCase()} · {tripName.toUpperCase()}
            </Text>
          ) : null}
          <Text style={[s.date, { color: ink }]}>{longDate(day.date)}</Text>
          {showingExample ? (
            <Pressable
              onPress={() => {
                lightImpact();
                const back = exampleFrom;
                setJournalExampleFrom(null);
                router.setParams({ trip: back } as never);
              }}
              accessibilityRole="button"
              style={[s.closeBtn, { borderColor: pageBorder, alignSelf: 'flex-start', paddingVertical: 7 }]}
            >
              <Ionicons name="arrow-back" size={15} color={ORANGE} />
              <Text style={{ color: ORANGE, fontSize: 14, fontWeight: '800' }}>{t('Back to my trip')}</Text>
            </Pressable>
          ) : !plans.length && tripId && tripId !== SHOWCASE_ID ? (
            <Pressable
              onPress={seeExample}
              accessibilityRole="button"
              style={[s.closeBtn, { borderColor: pageBorder, alignSelf: 'stretch', borderRadius: 16, paddingVertical: 9, paddingHorizontal: 12, gap: 8 }]}
            >
              <Ionicons name="sparkles-outline" size={16} color={ORANGE} />
              <Text style={{ color: sub, fontSize: 13.5, fontWeight: '700', flex: 1 }}>{t('No plans for this trip yet. See how a planned trip looks.')}</Text>
              <Text style={{ color: ORANGE, fontSize: 14, fontWeight: '800' }}>{t('See an example')}</Text>
            </Pressable>
          ) : null}

          {hero ? (
            <Pressable onPress={() => onOpenHotel(hero.hotel)} accessibilityRole="button" accessibilityLabel={hero.hotel.name} style={[s.hero, single || dayPlans.length ? { height: Math.max(190, Math.min(260, pageH * 0.36)) } : { flexGrow: 1, maxHeight: Math.max(210, pageH * 0.62) }]}>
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
          {quiet && hero && !dayPlans.length ? (
            <Text style={[s.quiet, { color: sub }]}>{t('Nothing booked to move today. A whole day to enjoy {0}.', { 0: hero.hotel.location || hero.hotel.name })}</Text>
          ) : null}

          {single ? (
            <View style={{ height: 230, borderRadius: 18, overflow: 'hidden', backgroundColor: '#0B1A20' }}>
              {dayMap(230)}
              <MapSizeButton onPress={() => setMapFull(true)} style={{ position: 'absolute', top: 10, right: 10 }} />
            </View>
          ) : null}

          {/* THE DAY'S PLANS: what you mean to do, in time order, each one tap to change; and a clear way to add more */}
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[s.kicker, { color: ORANGE, flex: 1 }]}>{t('Plans for the day').toUpperCase()}</Text>
              {dayPlans.some((p) => p.demo) ? <Text style={[s.exampleTag, { color: sub, borderColor: pageBorder }]}>{t('Example plans')}</Text> : null}
            </View>
            {dayPlans.map((p, i) => (
              <Pressable key={p.id} onPress={() => openEdit(p)} accessibilityRole="button" accessibilityLabel={`${p.time ? `${p.time}, ` : ''}${p.title}. ${t('Tap to change')}`} style={[s.planRow, { borderColor: pageBorder }]}>
                <View style={[s.planNum, { backgroundColor: ORANGE }]}>
                  <Text style={s.planNumTxt}>{planLetter(i)}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.rowTitle, { color: ink }]} numberOfLines={2}>
                    {p.title}
                  </Text>
                  <Text style={[s.rowSub, { color: sub }]} numberOfLines={2}>
                    {[p.time || t('Any time'), p.place && p.place.name !== p.title ? p.place.name : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                {/* route options to the plan's place (Oliver 18 Dec): walking, driving or public transport, in the phone's
                    own maps app (Apple Maps / Google Maps) */}
                {p.place && typeof p.place.lat === 'number' && typeof p.place.lng === 'number' ? (
                  <Pressable
                    onPress={() => {
                      lightImpact();
                      const go = (mode: 'walk' | 'drive' | 'transit') => void openDirections(p.place!.lat as number, p.place!.lng as number, p.place!.name, mode);
                      Alert.alert(
                        t('Get there'),
                        p.place!.address ? `${p.place!.name} · ${p.place!.address}` : p.place!.name,
                        [
                          { text: t('Walk'), onPress: () => go('walk') },
                          { text: t('Public transport'), onPress: () => go('transit') },
                          { text: t('Drive or taxi'), onPress: () => go('drive') },
                          ...(Platform.OS === 'ios' ? [{ text: t('Cancel'), style: 'cancel' as const }] : []),
                        ],
                        { cancelable: true },
                      );
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('Get there')}: ${p.place.name}`}
                    style={s.planDel}
                  >
                    <Ionicons name="navigate-circle" size={24} color={ORANGE} />
                  </Pressable>
                ) : null}
                <Pressable onPress={() => removePlan(p)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${t('Remove')} ${p.title}`} style={s.planDel}>
                  <Ionicons name="close" size={18} color={muted} />
                </Pressable>
              </Pressable>
            ))}
            {!dayPlans.length ? (
              <Text style={[s.quiet, { color: sub }]}>{t('Nothing planned yet. Add a sight, a table for dinner or a tour, with a time if you like.')}</Text>
            ) : null}
            <Pressable onPress={openAdd} accessibilityRole="button" style={[s.addBtn, { backgroundColor: ORANGE }]}>
              <Ionicons name="add-circle" size={22} color="#FFFFFF" />
              <Text style={s.addTxt}>{t('Add to this day')}</Text>
            </Pressable>
          </View>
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
          {/* no page number: on the Duo held like a book it peeked in at the bottom edge between the pages (12 Dec) */}
          {single && next ? (
            <Pressable onPress={() => turn(1)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Next day')} style={s.footBtn}>
              <Text style={[s.footTxt, { color: ink }]}>{shortDay(next.date)}</Text>
              <Ionicons name="chevron-forward" size={20} color={ORANGE} />
            </Pressable>
          ) : <View />}
        </View>
        {/* the spine's soft shadow on the inside edge */}
        {single ? null : <View pointerEvents="none" style={[s.spineL, { backgroundColor: isDark ? 'rgba(0,0,0,0.25)' : 'rgba(90,60,30,0.07)' }]} />}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: leftShade }]} />
      </Animated.View>

      {/* RIGHT PAGE: the day's map */}
      {single ? null : <Animated.View style={[s.page, { left: rightX, top, width: rightW, height: pageH, backgroundColor: paper, borderColor: pageBorder, borderTopLeftRadius: 6, borderBottomLeftRadius: 6 }, rightStyle]}>
        {/* the page itself behind the map's round corners: a dark ground showed as black tips (Oliver's Duo, 28 Dec 2026) */}
        <View style={{ flex: 1, margin: 10, borderRadius: 23, overflow: 'hidden' }}>
          {/* no map while the page turns, and a new one for each day: MapKit's Apple Maps logo and Legal mark, caught in the
              page's 3D turn, kept the stretched frame afterwards as a tall smeared stripe bottom left (Oliver's Duo, 12 Dec) */}
          {dayMap(pageH - 20 - 56)}
          <View pointerEvents="none" style={s.mapTag}>
            <Ionicons name="map-outline" size={14} color="#FFFFFF" />
            <Text style={s.mapTagTxt} numberOfLines={1}>
              {shortDay(day.date)}
              {/* the town only ("Sun 11 · Bangkok"): the hotel's full location ran out of room (Oliver's Duo, 12 Dec) */}
              {hero?.hotel.location ? ` · ${hero.hotel.location.split(',').pop()?.trim()}` : ''}
            </Text>
          </View>
          <MapSizeButton onPress={() => setMapFull(true)} style={{ position: 'absolute', top: 10, left: 10 }} />
        </View>
        <View style={[s.foot, { borderTopColor: pageBorder, backgroundColor: paper }]}>
          <View />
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
      </Animated.View>}
      <FullMap open={mapFull} onClose={() => setMapFull(false)} title={mapName}>{(_w, h) => dayMap(h, true)}</FullMap>

      {/* Undo, like the rest of Trips: on the left page, above its foot */}
      {undo && !editor ? (
        <View style={[s.undoBar, { left: leftX + 12, width: leftW - 24, top: top + pageH - 56 - 58 }]}>
          <Text style={s.undoTxt} numberOfLines={1}>
            {undo.label}
          </Text>
          <Pressable
            onPress={() => {
              undo.run();
              setUndo(null);
            }}
            hitSlop={10}
            accessibilityRole="button"
          >
            <Text style={s.undoBtn}>{t('Undo')}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* add or change a plan: a card over the left page, clear of the hinge, at the top so the keyboard leaves it visible */}
      {editor ? (
        <View style={StyleSheet.absoluteFill}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,14,8,0.35)' }]} onPress={closeUnlessTyping(() => setEditor(null))} accessibilityLabel={t('Cancel')} />
          <View style={[s.editor, { left: leftX, top, width: leftW, maxHeight: pageH, backgroundColor: paper, borderColor: pageBorder }]}>
            <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 18, gap: 12 }} keyboardShouldPersistTaps="handled">
              <Text style={[s.kicker, { color: ORANGE }]}>{(editor.id ? t('Change this plan') : t('Add to this day')).toUpperCase()} · {shortDay(editor.date)}</Text>
              <TextInput
                value={editor.title}
                onChangeText={(v) => setEditor({ ...editor, title: v })}
                placeholder={t('What are you doing? e.g. Dinner by the river')}
                placeholderTextColor={muted}
                returnKeyType="done"
                onSubmitEditing={saveEditor}
                style={[s.input, { color: ink, borderColor: pageBorder }]}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name="time-outline" size={20} color={sub} />
                <TextInput
                  value={editor.time}
                  onChangeText={(v) => {
                    setTimeBad(false);
                    setEditor({ ...editor, time: v });
                  }}
                  placeholder={t('Time (optional), e.g. 09:30')}
                  placeholderTextColor={muted}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  style={[s.input, { flex: 1, color: ink, borderColor: timeBad ? ORANGE : pageBorder }]}
                />
              </View>
              {timeBad ? <Text style={{ color: ORANGE, fontSize: 14, fontWeight: '700' }}>{t('Type the time like 09:30')}</Text> : null}
              {editor.place ? (
                <View style={[s.placeChip, { borderColor: ORANGE, alignSelf: 'flex-start' }]}>
                  <Ionicons name="location" size={15} color={ORANGE} />
                  <Text style={{ color: ink, fontSize: 15, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
                    {editor.place.address ? `${editor.place.name} · ${editor.place.address}` : editor.place.name}
                  </Text>
                  <Pressable onPress={() => setEditor({ ...editor, place: undefined })} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Remove')}>
                    <Ionicons name="close" size={16} color={muted} />
                  </Pressable>
                </View>
              ) : null}
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons name="map-outline" size={20} color={sub} />
                  <TextInput
                    value={addr.q}
                    onChangeText={(v) => setAddr({ ...addr, q: v, none: false })}
                    placeholder={t('Add an address, e.g. Storgata 1, Tromsø')}
                    placeholderTextColor={muted}
                    returnKeyType="search"
                    onSubmitEditing={searchAddress}
                    autoCorrect={false}
                    style={[s.input, { flex: 1, color: ink, borderColor: pageBorder }]}
                  />
                  <Pressable onPress={searchAddress} disabled={addr.q.trim().length < 3} accessibilityRole="button" accessibilityLabel={t('Find')} style={[s.placeChip, { borderColor: ORANGE, opacity: addr.q.trim().length < 3 ? 0.45 : 1 }]}>
                    <Text style={{ color: ORANGE, fontSize: 15, fontWeight: '800' }}>{t('Find')}</Text>
                  </Pressable>
                </View>
                {addr.loading ? <ActivityIndicator color={ORANGE} style={{ alignSelf: 'flex-start' }} /> : null}
                {addr.none ? <Text style={[s.rowSub, { color: muted }]}>{t("Couldn't find that address. Try the street and town.")}</Text> : null}
                {addr.list.map((r, i) => (
                  <Pressable
                    key={`${r.lat},${r.lng},${i}`}
                    onPress={() => {
                      lightImpact();
                      setEditor({ ...editor, title: editor.title.trim() ? editor.title : r.name, place: { name: r.name, address: r.address, lat: r.lat, lng: r.lng } });
                      setAddr({ q: '', list: [], loading: false, none: false });
                    }}
                    accessibilityRole="button"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}
                  >
                    <Ionicons name="location" size={18} color={ORANGE} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: ink, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>{r.name}</Text>
                      {r.address ? <Text style={[s.rowSub, { color: sub }]} numberOfLines={2}>{r.address}</Text> : null}
                    </View>
                  </Pressable>
                ))}
              </View>
              {nearHotel ? (
                <View style={{ gap: 8 }}>
                  <Text style={[s.rowSub, { color: sub }]}>{t('Places near {0}', { 0: nearHotel.name })}</Text>
                  {near.loading ? <ActivityIndicator color={ORANGE} style={{ alignSelf: 'flex-start' }} /> : null}
                  {!near.loading && !near.list.length ? <Text style={[s.rowSub, { color: muted }]}>{t('No places to suggest here yet. Type your own above.')}</Text> : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {near.list.map((pl) => (
                      <Pressable
                        key={pl.id}
                        onPress={() => setEditor({ ...editor, title: editor.title.trim() ? editor.title : pl.name, place: { name: pl.name, lat: pl.lat, lng: pl.lng } })}
                        accessibilityRole="button"
                        style={[s.placeChip, { borderColor: editor.place?.name === pl.name ? ORANGE : pageBorder }]}
                      >
                        <Ionicons name="location-outline" size={14} color={sub} />
                        <Text style={{ color: ink, fontSize: 14, fontWeight: '700', maxWidth: leftW - 90 }} numberOfLines={1}>
                          {pl.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
                {editor.id ? (
                  <Pressable
                    onPress={() => {
                      const p = plans.find((x) => x.id === editor.id);
                      if (p) removePlan(p);
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={s.ghostBtn}
                  >
                    <Ionicons name="trash-outline" size={18} color={ORANGE} />
                    <Text style={{ color: ORANGE, fontSize: 16, fontWeight: '800' }}>{t('Remove')}</Text>
                  </Pressable>
                ) : null}
                <View style={{ flex: 1 }} />
                <Pressable onPress={() => setEditor(null)} hitSlop={8} accessibilityRole="button" style={s.ghostBtn}>
                  <Text style={{ color: sub, fontSize: 16, fontWeight: '800' }}>{t('Cancel')}</Text>
                </Pressable>
                <Pressable
                  onPress={saveEditor}
                  disabled={!editor.title.trim() && !editor.place}
                  accessibilityRole="button"
                  style={[s.addBtn, { backgroundColor: ORANGE, paddingHorizontal: 20, opacity: !editor.title.trim() && !editor.place ? 0.45 : 1 }]}
                >
                  <Text style={s.addTxt}>{t('Save')}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      ) : null}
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
  mapTagTxt: { flexShrink: 1, color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  exampleTag: { fontSize: 12, fontWeight: '800', borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingVertical: 10, paddingLeft: 10, paddingRight: 6 },
  planNum: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  planNumTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  planDel: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 16 },
  addTxt: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  undoBar: { position: 'absolute', height: 48, borderRadius: 14, backgroundColor: '#1D1916', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  undoTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', flex: 1 },
  undoBtn: { color: '#FF8B5E', fontSize: 16, fontWeight: '900' },
  editor: { position: 'absolute', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', shadowColor: '#3A2A1A', shadowOpacity: 0.2, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17, fontWeight: '600' },
  placeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  ghostBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 6 },
});
