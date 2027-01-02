import { Ionicons, RoutePlane } from '../lib/SystemIcon';
import React from 'react';
import { Image, Platform, Pressable, View } from 'react-native';
import { Text } from '../lib/TText';
import type { LegTimes } from '../lib/homeTime';
import { applyLiveTimes, liveFlightLine, useLiveFlight, legEnds } from '../lib/flightStatus';
import { legOnlyDue } from '../lib/planePosition';
import type { Hotel } from '../lib/types';
import { FlightShareCardModal } from './FlightShareCardModal';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { dateLocale, t } from '../lib/i18n';

// A white airport departures board: it stays white in dark mode too, so it reads like a real board.
const BOARD = '#FFFFFF';
const BORDER = '#E8DDD0';
const INK = '#141210';
const SUB = '#6B625A';
const CORAL = '#E8501A';
const TILE = '#F2EDE7';
const TILE_LOW = '#E9E2DA';

/** Split-flap digits: each character on its own little tile with the hinge line across the middle. */
function Flaps({ text, size = 24, color = INK }: { text: string; size?: number; color?: string }) {
  const w = Math.round(size * 0.74);
  const h = Math.round(size * 1.32);
  return (
    <View style={{ flexDirection: 'row', direction: 'ltr', gap: 3 }}>
      {text.split('').map((ch, i) =>
        ch === ':' || ch === ' ' ? (
          <Text key={i} style={{ color, fontSize: size, fontWeight: '900', lineHeight: h, marginHorizontal: ch === ' ' ? 2 : -1 }}>
            {ch === ':' ? ':' : ''}
          </Text>
        ) : (
          <View key={i} style={{ width: w, height: h, borderRadius: 5, overflow: 'hidden', backgroundColor: TILE, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h / 2, backgroundColor: TILE_LOW }} />
            <Text
              style={{
                color,
                fontSize: size,
                fontWeight: '900',
                fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                lineHeight: h,
                textAlign: 'center',
              }}
            >
              {ch}
            </Text>
            <View style={{ position: 'absolute', left: 0, right: 0, top: h / 2 - 0.5, height: 1, backgroundColor: 'rgba(0,0,0,0.18)' }} />
          </View>
        )
      )}
    </View>
  );
}

/**
 * A board label ("DEPARTS · LOCAL"). In a narrow card (the trip planner's flight row on a 6.3" iPhone) the two
 * labels ran into each other ("DEPARTS · LOCALLANDS · LOCAL", QA 12 Dec): there the clock goes on a second line.
 */
function Label({ children, right, narrow }: { children: string; right?: boolean; narrow?: boolean }) {
  const text = narrow ? children.replace(' · ', '\n') : children;
  return (
    <Text
      style={{ color: SUB, fontSize: 11, lineHeight: 14, fontWeight: '900', letterSpacing: narrow ? 0.6 : 1, textAlign: right ? 'right' : 'left' }}
      numberOfLines={narrow ? 2 : 1}
      adjustsFontSizeToFit
      minimumFontScale={0.75}
    >
      {text}
    </Text>
  );
}

/**
 * A flight at a glance as a white airport departures board: the route big, departure and landing on split-flap
 * tiles in each airport's own time, and the same two moments in UK (home) time just as big, so nobody has to
 * work it out. Status, length and the live gate/delay on the day underneath. Used in the trip planner and on the
 * trip map's "Next flight" card.
 */
export default function FlightPassCard({
  lt: plannedLt,
  carrier,
  date,
  fromCode,
  toCode,
  progress,
  onPress,
  compact,
  hideHeader,
  stayHotel,
  fromHotel,
}: {
  lt: LegTimes;
  carrier?: string;
  date?: string;
  fromCode?: string;
  toCode?: string;
  progress?: number;
  isDark?: boolean;
  onPress?: () => void;
  compact?: boolean;
  /** the flight number and date are already shown above (the map's "Next flight" card) */
  hideHeader?: boolean;
  /** the hotel this flight takes you to: the photo and the stay on the share card */
  stayHotel?: Hotel | null;
  /** the hotel this flight takes you away from: the stay on the trip share card for the flight home */
  fromHotel?: Hotel | null;
}) {
  const [shareOpen, setShareOpen] = React.useState(false);
  // width of the times row: under ~260 pt each half is too narrow for "DEPARTS · UK TIME" on one line
  const [rowW, setRowW] = React.useState(0);
  const narrow = rowW > 0 && rowW < 260;
  const liveData = useLiveFlight(carrier, date, plannedLt.depart, undefined, legEnds({ fromCode, toCode }));
  // on the day, the board shows the live times (a delay moves departure; landing moves only when the airline says)
  const lt = applyLiveTimes(plannedLt, liveData);
  const live = liveFlightLine(liveData, { timesShown: true });
  // the airline's own logo instead of a generic plane, when we have it bundled
  const airline = AIRLINE_LOGO_ASSETS[airlineCode(carrier)];
  const est = lt.estimated ? '≈' : '';
  const [arrTime, arrDay] = (lt.arriveLocal || '').split(' ');
  const strip = (v?: string) => (v || '').replace(/\s*[+-]\d+d$/, '');
  // leaving from home's time zone, the local departure time already is UK time
  const depHome = strip(lt.departHome) || (!lt.departDiffLabel || lt.departDiffLabel === 'same time' ? lt.departLocal || '' : '');
  const arrHome = strip(lt.arriveHome) || (lt.diffLabel === 'same time' ? strip(lt.arriveLocal) : '');
  const when = date
    ? new Date(`${date}T12:00:00Z`).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    : null;
  // the bar and "% there" move on their own every 30 s from the live times (Oliver 11 Dec: stuck at 48% in the air)
  const [nowMs, setNowMs] = React.useState(Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const depMs = lt.depart?.getTime();
  const arrMs = lt.arrive?.getTime();
  const liveP = depMs && arrMs && arrMs > depMs && nowMs >= depMs ? Math.min(1, (nowMs - depMs) / (arrMs - depMs)) : null;
  const p = liveP != null ? liveP : typeof progress === 'number' ? Math.min(Math.max(progress, 0), 1) : null;
  const status = p != null
    ? (p >= 1 ? 'LANDED' : /* no news since it was due to leave: as on the Lock Screen card */ legOnlyDue(liveData, { carrier, date, fromCode, toCode }, depMs, arrMs, nowMs) ? 'SCHEDULED' : 'IN THE AIR')
    : lt.cancelled
      ? 'CANCELLED'
      : lt.depart && lt.depart.getTime() < Date.now()
        ? 'FLOWN'
        : lt.delayMin
          ? `DELAYED ${lt.delayMin >= 60 ? `${Math.floor(lt.delayMin / 60)}H ${lt.delayMin % 60}M` : `${lt.delayMin}M`}`
          : lt.liveKnown ? 'ON TIME' : 'SCHEDULED';
  const statusBg = status === 'IN THE AIR' || status === 'ON TIME' ? '#10B981' : status.startsWith('DELAYED') ? '#D97706' : status === 'CANCELLED' ? '#DC2626' : status === 'SCHEDULED' ? '#6B5C4F' : CORAL;
  const big = compact ? 22 : 26;
  const homeName = (lt.homeName || 'Home').toUpperCase();
  const sameTime = lt.diffLabel === 'same time';

  return (
    <Pressable
      onPress={onPress}
      // with nothing to do on a tap, leave it to the card around it (a Pressable with no onPress still took the touch)
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        `Flight ${carrier || ''} ${fromCode || ''} to ${toCode || ''}`,
        when,
        lt.departLocal ? `departs ${lt.departLocal} local` : 'no departure time yet',
        lt.arriveLocal ? `lands ${lt.arriveLocal} local` : '',
        arrHome ? `${arrHome} ${lt.homeName} time` : '',
      ]
        .filter(Boolean)
        .join(', ')}
      style={{ backgroundColor: BOARD, borderRadius: Platform.OS === 'android' ? 24 : 20, borderWidth: 1, borderColor: BORDER, padding: compact ? 12 : 14 }}
    >
      {hideHeader ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
          {airline ? (
            <Image source={airline.src} style={{ height: 18, width: Math.min(18 * airline.ratio, 96) }} resizeMode="contain" accessibilityIgnoresInvertColors />
          ) : (
            <Ionicons name="airplane" size={12} color={CORAL} />
          )}
          {/* the flight number and day say it all next to the airline's logo; "DEPARTURES" only when there's nothing
              else, so the line no longer cuts off on a phone (Oliver 11 Dec: "DEPARTURE…") */}
          <Text style={{ color: CORAL, fontSize: 11, fontWeight: '900', letterSpacing: 1, flex: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {(carrier || when ? [carrier?.toUpperCase(), when?.toUpperCase()] : ['DEPARTURES']).filter(Boolean).join('  ·  ')}
          </Text>
          <View style={{ backgroundColor: statusBg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>{status}</Text>
          </View>
        </View>
      )}

      {/* route: codes and cities, the plane between */}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: INK, fontSize: compact ? 24 : 28, fontWeight: '900', letterSpacing: 1 }}>{fromCode || '???'}</Text>
          {lt.departPlace ? (
            <Text style={{ color: SUB, fontSize: 11.5, fontWeight: '700' }} numberOfLines={1}>
              {lt.departPlace}
            </Text>
          ) : null}
        </View>
        <View style={{ alignItems: 'center', paddingHorizontal: 6 }}>
          <RoutePlane size={18} color={CORAL} />
          {lt.durationLabel ? <Text style={{ color: SUB, fontSize: 11, fontWeight: '800' }}>{lt.durationLabel}</Text> : null}
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Text style={{ color: INK, fontSize: compact ? 24 : 28, fontWeight: '900', letterSpacing: 1 }}>{toCode || '???'}</Text>
          {lt.arrivePlace ? (
            <Text style={{ color: SUB, fontSize: 11.5, fontWeight: '700' }} numberOfLines={1}>
              {lt.arrivePlace}
            </Text>
          ) : null}
        </View>
      </View>

      {lt.departLocal ? (
        <>
          {/* local times, each airport's own clock */}
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10, gap: 12 }}
            onLayout={(e) => {
              const w = Math.round(e.nativeEvent.layout.width);
              setRowW((v) => (Math.abs(v - w) < 2 ? v : w));
            }}
          >
            <View style={{ gap: 3, flex: 1, minWidth: 0 }}>
              <Label narrow={narrow}>{lt.departWas ? 'NEW TIME · LOCAL' : 'DEPARTS · LOCAL'}</Label>
              <Flaps text={lt.departLocal} size={big} color={lt.departWas ? '#D97706' : undefined} />
              {lt.departWas ? <Was time={lt.departWas} /> : null}
            </View>
            <View style={{ gap: 3, alignItems: 'flex-end', flex: 1, minWidth: 0 }}>
              <Label right narrow={narrow}>{arrDay ? (arrDay === '+1d' ? 'LANDS · NEXT DAY' : `LANDS · ${arrDay}`) : 'LANDS · LOCAL'}</Label>
              <Flaps text={arrTime ? `${est}${arrTime}`.replace('≈', '') : '--:--'} size={big} color={lt.arriveWas ? '#D97706' : undefined} />
              {lt.arriveWas ? <Was time={lt.arriveWas} right /> : null}
            </View>
          </View>
          {/* the same two moments in UK (home) time, just as big */}
          {!sameTime && (depHome || arrHome) ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: BORDER, gap: 12 }}>
              <View style={{ gap: 3, flex: 1, minWidth: 0 }}>
                <Label narrow={narrow}>{`DEPARTS · ${homeName} TIME`}</Label>
                <Flaps text={depHome || '--:--'} size={big} color={CORAL} />
              </View>
              <View style={{ gap: 3, alignItems: 'flex-end', flex: 1, minWidth: 0 }}>
                <Label right narrow={narrow}>{`LANDS · ${homeName} TIME`}</Label>
                <Flaps text={arrHome || '--:--'} size={big} color={CORAL} />
              </View>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {sameTime && lt.departPlace && lt.departDiffLabel && lt.departDiffLabel !== 'same time' ? (
              // flying home: the place you're leaving is the one with the difference ("Maldives +4h"), not "same time"
              <View style={{ backgroundColor: TILE, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ color: INK, fontSize: 11.5, fontWeight: '800' }}>{`${lt.departPlace} ${lt.departDiffLabel}`}</Text>
              </View>
            ) : sameTime ? (
              <View style={{ backgroundColor: TILE, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ color: INK, fontSize: 11.5, fontWeight: '800' }}>{`Same time as ${lt.homeName || 'home'}`}</Text>
              </View>
            ) : lt.diffLabel && lt.arrivePlace ? (
              <View style={{ backgroundColor: TILE, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ color: INK, fontSize: 11.5, fontWeight: '800' }}>{`${lt.arrivePlace} ${lt.diffLabel}`}</Text>
              </View>
            ) : null}
            {p != null ? (
              <View style={{ backgroundColor: TILE, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ color: CORAL, fontSize: 11.5, fontWeight: '800' }}>{`${Math.round(p * 100)}% there`}</Text>
              </View>
            ) : null}
            {lt.estimated ? (
              <View style={{ backgroundColor: TILE, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ color: SUB, fontSize: 11.5, fontWeight: '800' }}>Landing time estimated</Text>
              </View>
            ) : null}
            {/* share the flight with friends and family, like Flighty (Oliver 11 Dec) */}
            <Pressable
              onPress={() => setShareOpen(true)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t('Share this flight')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}
            >
              <Ionicons name="share-outline" size={12} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' }}>Share flight</Text>
            </Pressable>
          </View>
          {p != null ? (
            <View style={{ height: 4, borderRadius: 2, backgroundColor: TILE, marginTop: 10, overflow: 'hidden' }}>
              <View style={{ width: `${p * 100}%` as `${number}%`, height: 4, backgroundColor: CORAL }} />
            </View>
          ) : null}
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
          <Ionicons name="add-circle" size={14} color={CORAL} />
          <Text style={{ color: CORAL, fontSize: 12.5, fontWeight: '800' }}>Tap to add the departure time</Text>
        </View>
      )}
      {live ? (
        <Text style={{ color: '#059669', fontSize: 12, fontWeight: '800', marginTop: 8 }} numberOfLines={2}>
          {live}
        </Text>
      ) : null}
      {shareOpen ? (
        <FlightShareCardModal
          visible
          onClose={() => setShareOpen(false)}
          info={{ lt, live: liveData, carrier, date, fromCode, toCode, stayHotel, fromHotel }}
        />
      ) : null}
    </Pressable>
  );
}

/** "was 07:25" under a moved time, struck through like the Live Activity */
function Was({ time, right }: { time: string; right?: boolean }) {
  return (
    <Text style={{ color: SUB, fontSize: 12, fontWeight: '800', textAlign: right ? 'right' : 'left' }}>
      {'was '}
      <Text style={{ textDecorationLine: 'line-through' }}>{time}</Text>
    </Text>
  );
}
