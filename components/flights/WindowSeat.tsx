import React, { useMemo } from 'react';
import { View } from 'react-native';
import { pickForFlight, sightName, sightTime } from '../../lib/flightWindow';
import { t } from '../../lib/i18n';
import { Text } from '../../lib/TText';
import { seatSide, windowLetter, type WindowSight } from '../../lib/windowSeat';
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
        {kind === 'shade' ? <><View style={{ position: 'absolute', left: 8, bottom: 26, width: 30, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.9)' }} /><View style={{ position: 'absolute', left: 15, bottom: 31, width: 15, height: 13, borderRadius: 7.5, backgroundColor: 'rgba(255,255,255,0.9)' }} /></> : null}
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
export function WindowSeat({ f, card }: { f: FlightItem; /** a coloured card the height of the weather beside it */ card?: boolean }) {
  const { s, p } = useFS();
  const { fromCode, toCode } = f.leg;
  const pick = useMemo(() => pickForFlight(fromCode, toCode, f.dep, f.arr), [fromCode, toCode, f.dep, f.arr]);
  if (!pick || !fromCode || !toCode) return null;
  const mine = seatSide(f.leg.seat, f.leg.aircraft);
  const letter = windowLetter(pick.side, f.leg.aircraft);
  const left = pick.side === 'left';
  const when = (x: WindowSight) => sightTime(x, { dep: f.dep, arr: f.arr, fromCode: fromCode.toUpperCase(), toCode: toCode.toUpperCase() });
  const row = (x: WindowSight, i: number) => (
    <View key={`${x.kind}${x.name}${i}`} style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8, marginTop: 5 }}>
      <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '800' }}>{sightName(x)}</Text>
      <Text style={{ color: p.SUB, fontSize: 14, fontWeight: '600' }}>{x.kind === 'shade' ? t('from {time}', { time: when(x) }) : t('about {time}', { time: when(x) })}</Text>
    </View>
  );
  const yours = mine ? (mine === pick.side ? t('Your seat {seat} is on this side.', { seat: f.leg.seat! }) : t('Your seat {seat} is on the other side.', { seat: f.leg.seat! })) : letter ? t('Window seats are {letter}.', { letter }) : null;
  if (card) {
    const k = pick.see[0].kind;
    // deep enough all the way down for white writing
    const sky = k === 'sunset' ? 'linear-gradient(to bottom, #2B3A8C 0%, #96375F 55%, #B9541F 100%)' : k === 'sunrise' ? 'linear-gradient(to bottom, #34589C 0%, #7D6296 50%, #B4553F 100%)' : 'linear-gradient(to bottom, #1F5FA8 0%, #2F77B5 100%)';
    // the last two words stay together: "K." and "LHR" stood alone on lines of their own
    const held = (x: string) => x.replace(/ (\S+)$/, '\u00A0$1');
    const line = (x: WindowSight, i: number) => (
      <Text key={`${x.kind}${x.name}${i}`} style={{ color: '#FFFFFF', fontSize: 14.5, lineHeight: 19, fontWeight: '800' }}>
        {`${sightName(x)} `}<Text style={{ fontWeight: '600', color: '#FFFFFF' }}>{x.kind === 'shade' ? t('from {time}', { time: held(when(x)) }) : t('about {time}', { time: held(when(x)) })}</Text>
      </Text>
    );
    return (
      <View style={{ flex: 1, minWidth: 0 }}>
      <View accessible style={{ flexGrow: 1, minHeight: 164, borderRadius: 22, padding: 14, overflow: 'hidden', backgroundColor: '#34589C', backgroundImage: sky, experimental_backgroundImage: sky } as never}>
        {k === 'sunset' || k === 'sunrise' ? <View style={{ position: 'absolute', end: -30, bottom: -30, width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(255,205,120,0.3)' }} /> : null}
        <Text style={{ color: '#FFFFFF', fontSize: 19, lineHeight: 23, fontWeight: '900' }}>{left ? t('Sit on the left') : t('Sit on the right')}</Text>
        {yours ? <Text style={{ color: '#FFFFFF', fontSize: 14.5, lineHeight: 19, fontWeight: '600', marginTop: 2 }}>{held(yours)}</Text> : null}
        <View style={{ flex: 1, minHeight: 10 }} />
        {pick.see.map(line)}
        {pick.other.length ? <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '700', marginTop: 6 }}>{left ? t('From the right') : t('From the left')}</Text> : null}
        {pick.other.map(line)}
        <Text style={{ color: '#FFFFFF', fontSize: 12.5, lineHeight: 16, fontWeight: '500', marginTop: 5 }}>{k === 'shade' ? t('From the usual route') : t('Usual route. Clouds can hide it')}</Text>
      </View>
      </View>
    );
  }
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
      <Text style={[s.small, { marginTop: 10 }]}>{pick.see[0]?.kind === 'shade' ? t('From the usual route. The plane can fly another way on the day.') : t('From the usual route. The plane can fly another way on the day, and clouds can hide it.')}</Text>
    </View>
  );
}
