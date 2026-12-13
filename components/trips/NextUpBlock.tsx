import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Text } from '../../lib/TText';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { calendarDaysUntil, flightCountdown, flightInHours, tripCountdown } from '../../lib/countdown';
import { sortPlans, useDayPlans } from '../../lib/dayPlans';
import { flightStatusColor } from '../../lib/flightColors';
import { setFlightBoardOpen } from '../../lib/flightBoard';
import { applyLiveTimes, useLiveFlight } from '../../lib/flightStatus';
import { lightImpact } from '../../lib/haptics';
import { legTimes, useHomeTimeZone, type LegTimes } from '../../lib/homeTime';
import { t } from '../../lib/i18n';
import { baseHotelId, type ScheduledStop, type TransportLeg } from '../../lib/tripExport';
import type { Hotel } from '../../lib/types';
import { flightCanBePass } from '../../lib/walletPass';
import FlightPassCard from '../FlightPassCard';
import { Tiles } from '../FlipClock';
import { Image } from '../SafeImage';
import { FlightWalletButton } from '../WalletPassButton';
import type { TripCardColors } from './tripCardColors';
import { nightsLabel, stayRange } from './tripFormat';

/** A flight of the trip with its airports (from the trip map's journeys). */
export type NextUpFlight = {
  id: string;
  leg: TransportLeg;
  fromCode?: string;
  toCode?: string;
  /** 0-1 while it's in the air */
  progress?: number;
  /** the stop it takes you to (photo on the flight's share card) */
  stayHotel?: Hotel | null;
  /** the stop it takes you away from (the stay you had, on the trip share card) */
  fromHotel?: Hotel | null;
};

type Pick =
  | { kind: 'air'; f: NextUpFlight }
  | { kind: 'flight'; f: NextUpFlight }
  | { kind: 'today'; stop: ScheduledStop; day: number; days: number }
  | { kind: 'checkin'; stop: ScheduledStop }
  | { kind: 'after' }
  | null;

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** What's next on the trip right now: the flight in the air, else the next flight before the trip (or one today
 *  during it), today's hotel during the trip, the first check-in when there's no flight, the recap afterwards. */
export function pickNextUp(flights: NextUpFlight[], schedule: ScheduledStop[], homeZone: string, now: number): Pick {
  const air = flights.find((f) => typeof f.progress === 'number');
  if (air) return { kind: 'air', f: air };
  const today = isoDay(new Date(now));
  const timed = flights
    .map((f) => ({ f, lt: legTimes(f.leg, homeZone) }))
    .filter(({ f, lt }) => (lt.depart ? lt.depart.getTime() > now : f.leg.date ? f.leg.date >= today : false))
    .sort((a, b) => (a.lt.depart?.getTime() ?? Date.parse(`${a.f.leg.date}T12:00:00`)) - (b.lt.depart?.getTime() ?? Date.parse(`${b.f.leg.date}T12:00:00`)));
  const next = timed[0];
  const start = schedule[0]?.checkIn;
  const end = schedule[schedule.length - 1]?.checkOut;
  if (start && end && today >= start && today < end) {
    const soon = next && (next.lt.depart ? next.lt.depart.getTime() - now < 18 * 3600000 : next.f.leg.date === today);
    if (soon) return { kind: 'flight', f: next.f };
    const stop = schedule.find((s) => s.checkIn <= today && today < s.checkOut) ?? schedule[0];
    const day = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400000) + 1;
    const days = Math.max(1, Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400000));
    return { kind: 'today', stop, day, days };
  }
  if (next) return { kind: 'flight', f: next.f };
  // the flight home still on its way (no live position, e.g. offline in the air): keep showing it, not the recap,
  // until 10 minutes before it lands (Oliver 13 Dec)
  const homeward = flights
    .map((f) => ({ f, lt: legTimes(f.leg, homeZone) }))
    .find(({ lt }) => lt.depart && lt.arrive && lt.arrive.getTime() > lt.depart.getTime() && now < lt.arrive.getTime() - 10 * 60000 && now >= lt.depart.getTime());
  if (homeward) return { kind: 'flight', f: homeward.f };
  if (end && today >= end) return { kind: 'after' };
  const first = schedule.find((s) => s.checkIn >= today);
  return first ? { kind: 'checkin', stop: first } : null;
}

/**
 * NEXT UP on the trip card: changes with the trip. Before it, the next flight (route, flight number, terminal, gate,
 * the departure on flip tiles, "Flight in 209 days"); in the air, how far along with the landing time; during the trip,
 * today's hotel and the day's plans; afterwards, the trip recap. A trip with no flight shows the first check-in.
 */
export function NextUpBlock({
  tripId,
  flights,
  schedule,
  compact,
  c,
  recap,
  onOpenHotel,
}: {
  tripId: string;
  flights: NextUpFlight[];
  schedule: ScheduledStop[];
  compact: boolean;
  c: TripCardColors;
  /** the after-trip recap banner (TripRecapButton's card, which also opens itself once after the trip) */
  recap: React.ReactNode;
  onOpenHotel: (h: Hotel) => void;
}) {
  const homeZone = useHomeTimeZone();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const pick = useMemo(() => pickNextUp(flights, schedule, homeZone, now), [flights, schedule, homeZone, now]);
  const f = pick && (pick.kind === 'flight' || pick.kind === 'air') ? pick.f : null;
  const planned = useMemo(() => (f ? legTimes(f.leg, homeZone) : null), [f, homeZone]);
  const live = useLiveFlight(f?.leg.carrier, f?.leg.date, planned?.depart);
  const { plans } = useDayPlans(tripId);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [f?.id]);

  if (!pick) return null;
  if (pick.kind === 'after') return <>{recap}</>;

  const box = { backgroundColor: c.nextBg, borderRadius: 20, paddingHorizontal: compact ? 13 : 16, paddingVertical: compact ? 11 : 13 };
  const kicker = { color: c.nextKicker, fontSize: 11, fontWeight: '900' as const, letterSpacing: 1.4 };
  const title = { color: c.nextInk, fontSize: compact ? 19 : 22, fontWeight: '900' as const, letterSpacing: -0.3, marginTop: 2 };
  const sub = { color: c.nextSub, fontSize: compact ? 12 : 13, fontWeight: '600' as const, marginTop: 3 };

  if (f && planned) {
    const lt = applyLiveTimes(planned, live);
    // still on the ground after a delay: keep counting down to the new departure, not flying (Oliver 13 Dec, BA803 28 min late)
    const inAir = pick.kind === 'air' && !(lt.delayMin && !lt.tookOff && lt.depart && lt.depart.getTime() > now);
    const route = `${f.fromCode || f.leg.fromCode || ''} → ${f.toCode || f.leg.toCode || ''}`;
    const terminal = live?.depart.terminal || f.leg.terminal;
    const gate = live?.depart.gate || f.leg.gate;
    // no flight number = nothing to look the gate up with: say so instead of "Gate TBC" (Oliver 13 Dec, BA803 saved without one)
    const bits = f.leg.carrier
      ? [f.leg.carrier, terminal ? `T${terminal}` : null, gate ? `${t('Gate')} ${gate}` : t('Gate TBC')].filter(Boolean).join(' · ')
      : t('Add the flight number to see the gate');
    const depTime = (lt.departLocal || '').split(' ')[0];
    let countdown = '';
    let left = '';
    let pct = 0;
    if (inAir && lt.arrive && lt.depart) {
      const ms = Math.max(0, lt.arrive.getTime() - now);
      left = `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')}`;
      const total = lt.arrive.getTime() - lt.depart.getTime();
      pct = total > 0 ? Math.min(1, Math.max(0, (now - lt.depart.getTime()) / total)) : f.progress ?? 0;
    } else if (lt.cancelled) {
      countdown = t('Cancelled');
    } else {
      const h = lt.depart ? (lt.depart.getTime() - now) / 3600000 : NaN;
      countdown = Number.isFinite(h) && h < 24 ? flightInHours(h) : flightCountdown(calendarDaysUntil(f.leg.date || lt.depart || null)) ?? '';
      if (lt.delayMin) countdown = `${t('Late {n} min', { n: lt.delayMin })} · ${countdown}`;
    }
    const tiles = inAir ? left : depTime;
    const tileBlock = tiles ? (
      <View style={{ alignItems: 'flex-end', marginTop: compact ? 12 : 0 }}>
        <Tiles text={tiles} big={!compact} mid={compact} />
        <Text style={[sub, { marginTop: 5, color: lt.delayMin || lt.cancelled ? '#FBBF24' : c.nextSub, fontSize: 11.5 }]} numberOfLines={1}>
          {inAir ? `${t('Lands')} ${(lt.arriveLocal || '').split(' ')[0]} ${t('local')}` : countdown}
        </Text>
      </View>
    ) : null;
    const lead = (
      <View style={{ flexShrink: 1, minWidth: 0, flex: 1 }}>
        <Text style={kicker} numberOfLines={1}>
          {inAir ? `${t('In the air').toUpperCase()}${f.leg.carrier ? ` · ${f.leg.carrier}` : ''}` : `${t('Next up').toUpperCase()} · ${t('Flight').toUpperCase()}`}
        </Text>
        <Text style={title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {route}
        </Text>
        {inAir ? (
          <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.14)', marginTop: 8, overflow: 'hidden' }}>
            <View style={{ height: 5, width: `${Math.round(pct * 100)}%` as `${number}%`, backgroundColor: flightStatusColor(lt.delayMin, lt.cancelled) }} />
          </View>
        ) : (
          <Text style={sub} numberOfLines={2}>
            {bits}
          </Text>
        )}
      </View>
    );
    return (
      <View>
        <Pressable
          onPress={() => {
            lightImpact();
            setOpen((o) => !o);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${inAir ? t('In the air') : t('Next up')}: ${f.leg.carrier || ''} ${route}. ${inAir ? '' : `${depTime}, ${countdown}`}`}
          style={box}
        >
          {/* the departure clock beside the route, on small screens too, so Next up stays one short block */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 8 : 12 }}>
            {lead}
            {tileBlock}
          </View>
          {/* the full-screen flight board (the tent-mode view), as the map's flip clock had it */}
          <Pressable
            onPress={() => {
              lightImpact();
              setFlightBoardOpen(true);
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Open the full-screen flight board')}
            style={{ position: 'absolute', top: 10, right: 12 }}
          >
            <Ionicons name="expand" size={14} color="rgba(255,255,255,0.7)" />
          </Pressable>
        </Pressable>
        {open ? (
          <View style={{ marginTop: 8, gap: 6 }}>
            <FlightPassCard
              compact
              isDark={c.dark}
              lt={planned}
              carrier={f.leg.carrier}
              date={f.leg.date}
              fromCode={f.fromCode || f.leg.fromCode}
              toCode={f.toCode || f.leg.toCode}
              progress={f.progress}
              stayHotel={f.stayHotel ?? null}
              fromHotel={f.fromHotel ?? null}
            />
            {Platform.OS === 'ios' && flightCanBePass(f.leg) ? <FlightWalletButton leg={f.leg} /> : null}
          </View>
        ) : null}
      </View>
    );
  }

  const stop = pick.kind === 'today' || pick.kind === 'checkin' ? pick.stop : null;
  if (!stop) return null;
  const h = stop.hotel;
  const photo = resolveHotelPhotoSource(baseHotelId(h.id), h.thumbnail);
  const nightsTxt = nightsLabel(stop.nights);
  const todays = pick.kind === 'today' ? sortPlans(plans.filter((p) => p.date === isoDay(new Date(now)))) : [];
  const light = pick.kind === 'today';
  const ink = light ? c.ink : c.nextInk;
  const subC = light ? c.sub : c.nextSub;
  return (
    <Pressable
      onPress={() => {
        lightImpact();
        onOpenHotel(h);
      }}
      accessibilityRole="button"
      accessibilityLabel={h.name}
      style={[box, { flexDirection: 'row', alignItems: 'center', gap: 12 }, light && { backgroundColor: c.rowBg, borderWidth: 1, borderColor: c.line }]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[kicker, light && { color: c.deep }]} numberOfLines={1}>
          {pick.kind === 'today'
            ? `${t('Today').toUpperCase()} · ${t('Day {n} of {m}', { n: pick.day, m: pick.days }).toUpperCase()}`
            : `${t('Next up').toUpperCase()} · ${t('Check-in').toUpperCase()}`}
        </Text>
        {/* two lines sized by length, not iOS's two-line shrink-to-fit (it shrank some names to one tiny line) */}
        <Text style={[title, { color: ink }, h.name.length > 36 ? { fontSize: (title.fontSize ?? 18) - (h.name.length > 46 ? 3 : 1.5) } : null]} numberOfLines={2}>
          {h.name}
        </Text>
        <Text style={[sub, { color: subC }]} numberOfLines={2}>
          {pick.kind === 'today'
            ? todays.length
              ? todays.map((p) => `${p.title}${p.time ? ` ${p.time}` : ''}`).join(' · ')
              : `${stayRange(stop.checkIn, stop.checkOut)} · ${nightsTxt}`
            : `${stayRange(stop.checkIn, stop.checkOut)} · ${nightsTxt}${(() => {
                const d = tripCountdown(calendarDaysUntil(stop.checkIn));
                return d ? ` · ${d}` : '';
              })()}`}
        </Text>
      </View>
      {photo ? <Image source={photo} style={{ width: compact ? 48 : 58, height: compact ? 48 : 58, borderRadius: 12 }} contentFit="cover" /> : null}
    </Pressable>
  );
}
