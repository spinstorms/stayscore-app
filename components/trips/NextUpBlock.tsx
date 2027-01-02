import { lateForColour } from '../../lib/lateColour';
import { Ionicons } from '../../lib/SystemIcon';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, PixelRatio, Pressable, View } from 'react-native';
import { PressableBounce } from '../Motion';
import * as Clipboard from 'expo-clipboard';
import { readFlightTimer } from '../../lib/flightTimerText';
import { optionalPackage } from '../../lib/nativeOptional';
import { Text } from '../../lib/TText';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { calendarDaysUntil, flightCountdown, flightInHours, tripCountdown } from '../../lib/countdown';
import { sortPlans, useDayPlans } from '../../lib/dayPlans';
import { flightStatusColor } from '../../lib/flightColors';
import { legOnlyDue } from '../../lib/planePosition';
import { applyLiveTimes, heldOnGroundByData, manualDelayOf, manualLandingOf, setManualDelay, setManualLanding, useLiveFlight, legEnds } from '../../lib/flightStatus';
import { useThemeColors } from '../../lib/theme';
import { lightImpact } from '../../lib/haptics';
import { awayFromHome, homeLanding, legTimes, type LegTimes, useHomeNow, useHomeTimeZone } from '../../lib/homeTime';
import { t } from '../../lib/i18n';
import type { OwnStay } from '../../lib/ownStays';
import { tripSpan } from '../../lib/tripSpan';
import { baseHotelId, type ScheduledStop, type TransportLeg } from '../../lib/tripExport';
import type { Hotel } from '../../lib/types';
import { Tiles } from '../FlipClock';
import { Image } from '../SafeImage';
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
export function pickNextUp(flights: NextUpFlight[], schedule: ScheduledStop[], homeZone: string, now: number, own: OwnStay[] = []): Pick {
  const air = flights.find((f) => typeof f.progress === 'number');
  if (air) return { kind: 'air', f: air };
  const today = isoDay(new Date(now));
  const timed = flights
    .map((f) => ({ f, lt: legTimes(f.leg, homeZone) }))
    .filter(({ f, lt }) => (lt.depart ? lt.depart.getTime() > now : f.leg.date ? f.leg.date >= today : false))
    .sort((a, b) => (a.lt.depart?.getTime() ?? Date.parse(`${a.f.leg.date}T12:00:00`)) - (b.lt.depart?.getTime() ?? Date.parse(`${b.f.leg.date}T12:00:00`)));
  const next = timed[0];
  // a hotel you added yourself is part of the trip too: it is not over while you are still there
  const { start, end } = tripSpan(schedule, schedule.length ? own : []);
  if (start && end && today >= start && today < end) {
    const soon = next && (next.lt.depart ? next.lt.depart.getTime() - now < 18 * 3600000 : next.f.leg.date === today);
    if (soon) return { kind: 'flight', f: next.f };
    const here = schedule.find((s) => s.checkIn <= today && today < s.checkOut);
    // tonight is in your own hotel, which has its box right under this one
    if (!here && own.some((s) => (s.checkIn ?? '') <= today && today < (s.checkOut ?? ''))) return next ? { kind: 'flight', f: next.f } : null;
    const stop = here ?? schedule[0];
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
  own,
  compact,
  c,
  recap,
  onOpenHotel,
}: {
  tripId: string;
  flights: NextUpFlight[];
  schedule: ScheduledStop[];
  own?: OwnStay[];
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
  const { isDark } = useThemeColors();
  const pick = useMemo(() => pickNextUp(flights, schedule, homeZone, now, own), [flights, schedule, homeZone, now, own]);
  const f = pick && (pick.kind === 'flight' || pick.kind === 'air') ? pick.f : null;
  const planned = useMemo(() => (f ? legTimes(f.leg, homeZone) : null), [f, homeZone]);
  const live = useLiveFlight(f?.leg.carrier, f?.leg.date, planned?.depart, undefined, legEnds(f?.leg));
  // the clock at home, live, whenever the flight touches another clock (Oliver 20 Dec: home time at all times)
  const homeNow = useHomeNow(homeZone, f ? awayFromHome(f.leg.fromCode, f.leg.toCode, homeZone) : false);
  const { plans } = useDayPlans(tripId);

  if (!pick) return null;
  if (pick.kind === 'checkin') return null;
  // more than a day off, the flight or first stay has its own box right under this, with the same facts and how long is left:
  // never the same thing twice (Oliver, 27 Dec 2026, design B). On the day this is the live panel again.
  if ((pick.kind === 'flight' && !!f?.leg.carrier && planned?.depart && planned.depart.getTime() - now > 24 * 3600000)) return null;
  if (pick.kind === 'after') return <>{recap}</>;

  const box = { backgroundColor: c.nextBg, borderRadius: 20, paddingHorizontal: compact ? 13 : 16, paddingVertical: compact ? 11 : 13 };
  const kicker = { color: c.nextKicker, fontSize: 11, fontWeight: '900' as const, letterSpacing: 1.4 };
  const title = { color: c.nextInk, fontSize: compact ? 19 : 22, fontWeight: '900' as const, letterSpacing: -0.3, marginTop: 2 };
  const sub = { color: c.nextSub, fontSize: compact ? 12 : 13, fontWeight: '600' as const, marginTop: 3 };

  if (f && planned) {
    const lt = applyLiveTimes(planned, live);
    // still on the ground after a delay: keep counting down to the new departure, not flying (Oliver 13 Dec, BA803 28 min late)
    // and still on the ground when the data hasn't seen a take-off (BA612 18 Dec: pushed back, then held 25 min by
    // a runway closure)
    const heldOnGround = !lt.tookOff && heldOnGroundByData(live, lt.depart?.getTime() ?? planned.depart?.getTime());
    const inAir = pick.kind === 'air' && !heldOnGround && !(lt.delayMin && !lt.tookOff && lt.depart && lt.depart.getTime() > now);
    // no news since it was due to leave: the card's and the widgets' words, not "In the air" by the clock alone
    const landClock = (lt.arriveLocal || '').split(' ')[0];
    const due = inAir && !!landClock && legOnlyDue(live, f.leg, lt.depart?.getTime(), lt.arrive?.getTime(), now);
    // "We're delayed": from 3 h before the timetable departure until take-off, for a delay the feeds haven't caught
    const planDep = planned.depart?.getTime();
    // before take-off: a later departure; in the air: move the landing (Oliver 18 Dec: keep it in flight too)
    const planArr = planned.arrive?.getTime();
    const canReportDelay = !!f.leg.carrier && !!f.leg.date && !lt.cancelled && planDep != null && now > planDep - 3 * 3600000 && now < (inAir && planArr ? planArr + 2 * 3600000 : planDep + 3 * 3600000);
    const route = `${f.fromCode || f.leg.fromCode || ''} → ${f.toCode || f.leg.toCode || ''}`;
    const terminal = live?.depart.terminal || f.leg.terminal;
    const gate = live?.depart.gate || f.leg.gate;
    // no flight number = nothing to look the gate up with: say so instead of "Gate TBC" (Oliver 13 Dec, BA803 saved without one)
    const bits = f.leg.carrier
      ? [f.leg.carrier, terminal ? `T${String(terminal).replace(/^T(?=\d)/i, '')}` : null, gate ? `${t('Gate')} ${gate}` : t('Gate TBC')].filter(Boolean).join(' · ')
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
        <Text style={[sub, { marginTop: 5, color: flightStatusColor(lateForColour(lt, inAir), lt.cancelled), fontSize: 11.5 }]} numberOfLines={inAir ? 2 : 1}>
          {due ? t('Due to land {time}', { time: landClock }) : inAir ? `${t('Lands')} ${landClock} ${t('local')}` : countdown}
          {inAir && homeLanding(lt) ? ` · ${t('{time} at home', { time: homeLanding(lt)! })}` : ''}
          {homeNow && !inAir ? ` · ${t('now {time}', { time: `${planned.homeName} ${homeNow}` })}` : ''}
        </Text>
      </View>
    ) : null;
    const lead = (
      // over the clock, with large text, it takes its own height: as a share of none it was not there at all (2 Jan 2027)
      <View style={PixelRatio.getFontScale() > 1.15 ? { minWidth: 0 } : { flexShrink: 1, minWidth: 0, flex: 1 }}>
        {/* the clock beside it squeezed 'NEXT UP · FLIGHT' to 'NEXT UP · FLI…' on the Fold (Oliver's video, 21 Dec) */}
        <Text style={kicker} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {inAir && !due ? `${t('In the air').toUpperCase()}${f.leg.carrier ? ` · ${f.leg.carrier}` : ''}` : due ? (f.leg.carrier || t('Flight')).toUpperCase() : t('Next flight').toUpperCase()}
          {/* opens the flight's card in Flights: the arrow sits after the label, clear of the clock (Oliver 14 Dec) */}
          {'  ›'}
        </Text>
        <Text style={title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {route}
        </Text>
        {inAir ? (
          <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.14)', marginTop: 8, overflow: 'hidden' }}>
            <View style={{ height: 5, width: `${Math.round(pct * 100)}%` as `${number}%`, backgroundColor: flightStatusColor(lateForColour(lt, inAir), lt.cancelled) }} />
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
        <PressableBounce scaleTo={0.97}
          onPress={() => {
            lightImpact();
            // the planner plans, Flights follows the flight: this opens the flight's card there, with live status,
            // gate, the board, Lock Screen and Wallet (Oliver 14 Dec: no button doing the same job in two places)
            router.push({ pathname: '/flights', params: { carrier: f.leg.carrier || '', date: f.leg.date || '' } } as never);
          }}
          accessibilityRole="button"
          accessibilityHint={t('Opens this flight in Flights')}
          accessibilityLabel={`${due ? t('Due to land {time}', { time: landClock }) : inAir ? t('In the air') : t('Next up')}: ${f.leg.carrier || ''} ${route}. ${inAir ? '' : `${depTime}, ${countdown}`}`}
          style={box}
        >
          {/* the departure clock beside the route, on small screens too, so Next up stays one short block */}
          {/* at bigger text sizes (Oliver 21 Dec, his mum's Pixel) the route squeezed to "N… BR 6…" beside the clock, so the
              route sits above the clock instead */}
          <View style={PixelRatio.getFontScale() > 1.15 ? { gap: 10 } : { flexDirection: 'row', alignItems: 'center', gap: compact ? 8 : 12 }}>
            {lead}
            {tileBlock}
          </View>
        </PressableBounce>
        {canReportDelay ? <DelayChips light={!isDark /* it lies on the page, not on the dark card */} carrier={f.leg.carrier} date={f.leg.date} liveDelay={lt.delayMin || 0} inAir={inAir} arriveMs={lt.arrive?.getTime()} schedArriveMs={planArr} arriveClock={lt.arriveLocal?.split(' ')[0]} /> : null}
        {/* up in the air: say what still works with no internet (Oliver 26 Dec 2026); the full list is on the flight's card */}
        {inAir ? (
          <PressableBounce scaleTo={0.97}
            onPress={() => { lightImpact(); router.push('/higher-lower?offline=1' as never); }}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, minHeight: 48, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#0B6E73' }}
          >
            <Ionicons name="game-controller" size={19} color="#FFFFFF" />
            <Text style={{ flex: 1, minWidth: 0, color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '700' }}>{t('Play Higher or Lower, no internet needed')}</Text>
            <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
          </PressableBounce>
        ) : null}
      </View>
    );
  }

  const stop = pick.kind === 'today' ? pick.stop : null;
  if (!stop) return null;
  const h = stop.hotel;
  const photo = resolveHotelPhotoSource(baseHotelId(h.id), h.thumbnail);
  const nightsTxt = nightsLabel(stop.nights);
  const todays = pick.kind === 'today' ? sortPlans(plans.filter((p) => p.date === isoDay(new Date(now)))) : [];
  const light = pick.kind === 'today';
  const ink = light ? c.ink : c.nextInk;
  const subC = light ? c.sub : c.nextSub;
  return (
    <PressableBounce scaleTo={0.97}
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
    </PressableBounce>
  );
}

/** The closed button: grey outline with a clock, so it reads as "tap to set it yourself", never as a status that says the
 * flight IS late (Oliver 19 Dec: "it looks like it is telling us the flight is delayed"). Yellow only once you've set one. */
function DelayTrigger({ label, set, light, onPress }: { label: string; set: boolean; light?: boolean; onPress: () => void }) {
  const ink = set ? (light ? '#8A4B00' : '#FBBF24') : light ? '#4A4640' : 'rgba(255,255,255,0.82)';
  return (
    <PressableBounce scaleTo={0.94}
      onPress={() => { lightImpact(); onPress(); }}
      accessibilityRole="button"
      accessibilityHint={t('Lets you set the delay or landing time yourself when the airline hasn’t updated it')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: set ? (light ? 'rgba(200,120,0,0.45)' : 'rgba(251,191,36,0.55)') : light ? 'rgba(27,26,23,0.18)' : 'rgba(255,255,255,0.22)', backgroundColor: set ? (light ? 'rgba(232,140,0,0.12)' : 'rgba(251,191,36,0.16)') : 'transparent', opacity: pressed ? 0.7 : 1 })}
    >
      <Ionicons name={set ? 'time' : 'create-outline'} size={14} color={ink} />
      <Text style={{ color: ink, fontSize: 13, fontWeight: '800' }}>{label}</Text>
    </PressableBounce>
  );
}

/**
 * "We're delayed" (Oliver 18 Dec, BA612): the traveller's own delay while the flight feeds still say on time. Moves the
 * card, Lock Screen and widgets at once; the real data takes over when it shows a bigger delay or the take-off.
 * Inline chips (an alert can't hold four choices on Android).
 */
export function DelayChips({ carrier, date, liveDelay, light, inAir, arriveMs, schedArriveMs, arriveClock }: { carrier?: string; date?: string; liveDelay: number; /** on a light card (the Flights screen) */ light?: boolean; /** in the air: the chips move the landing */ inAir?: boolean; arriveMs?: number; schedArriveMs?: number; /** the landing on the destination's clock, to read an "Arrival 14:05" */ arriveClock?: string }) {
  const [open, setOpen] = useState(false);
  const [, bump] = useState(0);
  const mine = manualDelayOf(carrier, date);
  if (inAir && arriveMs && schedArriveMs) {
    const mineLand = manualLandingOf(carrier, date);
    const moveLanding = (d: number | null) => {
      lightImpact();
      void setManualLanding(carrier, date, d == null ? null : arriveMs + d * 60000, schedArriveMs).then(() => { bump((x) => x + 1); setOpen(false); });
    };
    const chipA = (label: string, onPress: () => void, strong?: boolean) => (
      <PressableBounce scaleTo={0.94} key={label} onPress={onPress} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: strong ? '#FBBF24' : light ? 'rgba(232,140,0,0.12)' : 'rgba(251,191,36,0.16)', borderWidth: 1, borderColor: light ? 'rgba(200,120,0,0.45)' : 'rgba(251,191,36,0.55)' }}>
        <Text style={{ color: strong ? '#1B1A17' : light ? '#8A4B00' : '#FBBF24', fontSize: 13, fontWeight: '800' }}>{label}</Text>
      </PressableBounce>
    );
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {open
          ? [
              chipA(t('{n} min', { n: '−15' }), () => moveLanding(-15), true),
              chipA(t('{n} min', { n: '−5' }), () => moveLanding(-5), true),
              chipA(t('+{n} min', { n: 5 }), () => moveLanding(5), true),
              chipA(t('+{n} min', { n: 15 }), () => moveLanding(15), true),
              // copy the plane's own timer (Live Text on a photo of the seat-back screen, Google Lens, or the Wi-Fi
              // portal page) and paste it here (Oliver 18 Dec)
              chipA(t('Paste the plane\'s timer'), () => {
                lightImpact();
                void Clipboard.getStringAsync().then((txt) => {
                  const r = txt ? readFlightTimer(txt, arriveMs, arriveClock) : null;
                  if (!r) {
                    Alert.alert(t('No flight time found'), t('Copy the part that says the time to destination or the arrival time, from a photo of the screen (Live Text or Google Lens) or the Wi-Fi page, then try again.'));
                    return;
                  }
                  void setManualLanding(carrier, date, r.landAtMs, schedArriveMs).then(() => { bump((x) => x + 1); setOpen(false); });
                });
              }),
              // N173 (next build): photograph the screen, or pick a screenshot, and read it on the phone
              ...(scanAvailable()
                ? [
                    chipA(t('Scan the screen'), () => void scanFlightTimer('camera', arriveMs, arriveClock).then((r) => { if (r != null) void setManualLanding(carrier, date, r, schedArriveMs).then(() => { bump((x) => x + 1); setOpen(false); }); })),
                    chipA(t('From a photo'), () => void scanFlightTimer('library', arriveMs, arriveClock).then((r) => { if (r != null) void setManualLanding(carrier, date, r, schedArriveMs).then(() => { bump((x) => x + 1); setOpen(false); }); })),
                  ]
                : []),
              ...(mineLand != null ? [chipA(t('Use the flight data'), () => moveLanding(null))] : []),
              chipA(t('Cancel'), () => setOpen(false)),
            ]
          : <DelayTrigger label={mineLand != null ? t('Landing time set by you · change') : t('Landing time wrong? Set it')} set={mineLand != null} light={light} onPress={() => setOpen(true)} />}
      </View>
    );
  }
  const set = (m: number) => {
    lightImpact();
    void setManualDelay(carrier, date, m).then(() => {
      bump((x) => x + 1);
      setOpen(false);
      void (require('../../lib/widgetSync') as typeof import('../../lib/widgetSync')).refreshLiveActivity().catch(() => undefined);
    });
  };
  const base = Math.max(mine, liveDelay);
  const chip = (label: string, onPress: () => void, strong?: boolean) => (
    <PressableBounce scaleTo={0.94} key={label} onPress={onPress} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: strong ? '#FBBF24' : light ? 'rgba(232,140,0,0.12)' : 'rgba(251,191,36,0.16)', borderWidth: 1, borderColor: light ? 'rgba(200,120,0,0.45)' : 'rgba(251,191,36,0.55)' }}>
      <Text style={{ color: strong ? '#1B1A17' : light ? '#8A4B00' : '#FBBF24', fontSize: 13, fontWeight: '800' }}>{label}</Text>
    </PressableBounce>
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
      {open
        ? [
            chip(t('+{n} min', { n: 15 }), () => set(base + 15), true),
            chip(t('+{n} min', { n: 30 }), () => set(base + 30), true),
            chip(t('+{n} min', { n: 60 }), () => set(base + 60), true),
            ...(mine ? [chip(t('Clear my delay'), () => set(0))] : []),
            chip(t('Cancel'), () => setOpen(false)),
          ]
        : <DelayTrigger label={mine ? t('Delayed {n} min (yours) · change', { n: mine }) : t('Running late? Set a delay')} set={!!mine} light={light} onPress={() => setOpen(true)} />}
    </View>
  );
}

// ---- N173: scan the plane's flight timer (seat-back screen or Wi-Fi portal), read on the phone ----
type Picker = {
  requestCameraPermissionsAsync: () => Promise<{ granted: boolean }>;
  launchCameraAsync: (o: object) => Promise<{ canceled: boolean; assets?: { uri: string }[] }>;
  launchImageLibraryAsync: (o: object) => Promise<{ canceled: boolean; assets?: { uri: string }[] }>;
};
function picker(): Picker | null {
  // the shared optional-module check: on a build without the camera module (Android 1.4.9), requiring the package
  // throws while loading, which Metro reports as fatal even inside try/catch, and the delay chips went grey
  // (Oliver 19 Dec, Pixel Fold: "Cannot find native module 'ExponentImagePicker'")
  return optionalPackage<Picker>('ExponentImagePicker', () => require('expo-image-picker'));
}
function recognizer(): ((uri: string) => Promise<string>) | null {
  try {
    const b = (require('../../lib/widgetSync') as typeof import('../../lib/widgetSync')).getNativeBridgeForFlights?.() as { recognizeText?: (uri: string) => Promise<string> } | null;
    return b?.recognizeText ? (u: string) => b.recognizeText!(u) : null;
  } catch {
    return null;
  }
}
function scanAvailable(): boolean {
  return !!picker() && !!recognizer();
}
async function scanFlightTimer(from: 'camera' | 'library', arriveMs: number, arriveClock?: string): Promise<number | null> {
  const p = picker();
  const read = recognizer();
  if (!p || !read) return null;
  lightImpact();
  try {
    if (from === 'camera') {
      const perm = await p.requestCameraPermissionsAsync();
      if (!perm.granted) return null;
    }
    const res = from === 'camera' ? await p.launchCameraAsync({ quality: 0.8 }) : await p.launchImageLibraryAsync({ quality: 0.8, mediaTypes: ['images'] });
    const uri = !res.canceled ? res.assets?.[0]?.uri : undefined;
    if (!uri) return null;
    const text = await read(uri);
    const r = text ? readFlightTimer(text, arriveMs, arriveClock) : null;
    if (!r) {
      Alert.alert(t('No flight time found'), t('Get the time to destination or the arrival time in the picture, as close and straight as you can, and try again.'));
      return null;
    }
    return r.landAtMs;
  } catch {
    return null;
  }
}
