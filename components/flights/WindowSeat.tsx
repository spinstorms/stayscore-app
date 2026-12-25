import React, { useMemo } from 'react';
import { View } from 'react-native';
import { airportByCode, formatInZone, airportTimeZone } from '../../lib/airports';
import { alongRoute, distKm, flightRoute } from '../../lib/flightPath';
import { t } from '../../lib/i18n';
import { Text } from '../../lib/TText';
import { seatSide, windowLetter, windowPick, type WindowSight } from '../../lib/windowSeat';
import { useFS, type FlightItem } from '../FlightsScreen';

/** a plane window with that view in it: a round-cornered pane, sky, sun or a mountain, drawn (no picture to load) */
function Pane({ kind, dim }: { kind: WindowSight['kind'] | null; dim?: boolean }) {
  const sky =
    kind === 'sunset' ? 'linear-gradient(to bottom, #2B3A8C 0%, #C2456B 48%, #FF9A3D 78%, #FFC971 100%)'
    : kind === 'sunrise' ? 'linear-gradient(to bottom, #3E6BB8 0%, #F2A48B 55%, #FFE09A 100%)'
    : 'linear-gradient(to bottom, #2F7FD6 0%, #A9D8F7 100%)';
  return (
    <View style={{ width: 62, height: 84, borderRadius: 28, padding: 6, backgroundColor: '#E9E6E1', opacity: dim ? 0.45 : 1 }}>
      <View style={{ flex: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: '#5FA5E0', backgroundImage: sky, experimental_backgroundImage: sky } as never}>
        {kind === 'sunset' || kind === 'sunrise' ? <View style={{ position: 'absolute', left: 14, bottom: 12, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFF2C4' }} /> : null}
        {kind === 'sight' ? (
          <>
            <View style={{ position: 'absolute', left: -2, bottom: -26, width: 54, height: 54, backgroundColor: '#35506E', transform: [{ rotate: '45deg' }] }} />
            <View style={{ position: 'absolute', left: 18.5, bottom: 27, width: 13, height: 13, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] }} />
          </>
        ) : null}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 9, backgroundColor: 'rgba(255,255,255,0.45)' }} />
      </View>
    </View>
  );
}

/** Which side to sit on for the sunset and the sights (Oliver 25 Dec: "knowing which side Mount Fuji would be on") */
export function WindowSeat({ f }: { f: FlightItem }) {
  const { s, p } = useFS();
  const a = airportByCode(f.leg.fromCode);
  const b = airportByCode(f.leg.toCode);
  const pick = useMemo(() => {
    if (!a || !b || distKm(a, b) < 150) return null;
    const route = flightRoute(a, b);
    return windowPick((k) => alongRoute(route, k), f.dep, f.arr, b.code);
  }, [a, b, f.dep, f.arr]);
  if (!pick || !a || !b) return null;
  const mine = seatSide(f.leg.seat, f.leg.aircraft);
  const letter = windowLetter(pick.side, f.leg.aircraft);
  const left = pick.side === 'left';
  const name = (x: WindowSight) => (x.kind === 'sunset' ? t('Sunset') : x.kind === 'sunrise' ? t('Sunrise') : t(x.name));
  // the first half in the time of where you left, the rest in the time of where you land
  const when = (x: WindowSight) => {
    const end = x.at - f.dep > (f.arr - f.dep) / 2;
    const c = end ? b.code : a.code;
    return `${formatInZone(new Date(x.at), airportTimeZone(c)!)} ${c}`;
  };
  const row = (x: WindowSight, i: number) => (
    <View key={`${x.kind}${x.name}${i}`} style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8, marginTop: 5 }}>
      <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '800' }}>{name(x)}</Text>
      <Text style={{ color: p.SUB, fontSize: 14, fontWeight: '600' }}>{t('about {time}', { time: when(x) })}</Text>
    </View>
  );
  return (
    <View style={{ marginTop: 14, padding: 16, borderRadius: 22, backgroundColor: p.TILE }}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <Pane kind={pick.see[0].kind} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: p.INK, fontSize: 19, fontWeight: '900' }}>{left ? t('Sit on the left') : t('Sit on the right')}</Text>
          <Text style={{ color: p.SUB, fontSize: 14, fontWeight: '600', marginTop: 2 }}>
            {mine ? (mine === pick.side ? t('Your seat {seat} is on this side.', { seat: f.leg.seat! }) : t('Your seat {seat} is on the other side.', { seat: f.leg.seat! })) : letter ? t('Window seats are {letter}.', { letter }) : t('For the best view from the window.')}
          </Text>
          {pick.see.map(row)}
        </View>
      </View>
      {pick.other.length ? (
        <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: p.LINE }}>
          <Text style={{ color: p.SUB, fontSize: 14, fontWeight: '800' }}>{left ? t('From the right') : t('From the left')}</Text>
          {pick.other.map(row)}
        </View>
      ) : null}
      <Text style={[s.small, { marginTop: 10 }]}>{t('From the usual route. The plane can fly another way on the day, and clouds can hide it.')}</Text>
    </View>
  );
}
