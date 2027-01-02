import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { fmtNum } from '../lib/format';
import { airlineNow } from '../lib/airlineRoutes';
import { airportTown } from '../lib/legSlots';
import { lightImpact } from '../lib/haptics';
import { useHomeTimeZone } from '../lib/homeTime';
import { t } from '../lib/i18n';
import { routes } from '../lib/nav';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { flyingNumbers } from '../lib/flyingNumbers';
import { Text } from '../lib/TText';
import type { TransportLeg } from '../lib/tripExport';
import { AirlineBadge } from './AirlineBadge';
import { flightMiles, loadAllFlights, type FlightItem } from './FlightsScreen';
import { Group, LineRow } from './FullPage';
import WorldAirportsMap from './flights/WorldAirportsMap';
import { airlineMap, placesWords } from './flights/WorldAirportsScreen';
import { BoxIn, PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';

const ANDROID = Platform.OS === 'android';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const flightsTab = (tab: string) => (ANDROID ? router.push(`/flights?tab=${tab}` as never) : router.navigate({ pathname: '/my-flights', params: { tab, tap: String(Date.now()) } } as never));
const same = (a: TransportLeg, b: TransportLeg) => a.carrier === b.carrier && a.date === b.date;

/** every flight of yours on this phone, the same list the Passport counts: not family's, not the example (nothing is looked up) */
export function useMyFlights(on: boolean): FlightItem[] {
  const home = useHomeTimeZone();
  const [list, setList] = useState<FlightItem[]>([]);
  useFocusEffect(useCallback(() => {
    if (!on) return undefined;
    let here = true;
    loadAllFlights(home).then((x) => { if (here) setList(x.filter((f) => !f.demo && !f.who)); }).catch(() => undefined);
    return () => { here = false; };
  }, [home, on]));
  return list;
}

/** the flights after the one shown above them */
export function ComingFlights({ list, lead }: { list: FlightItem[]; lead?: TransportLeg }) {
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const all = list.filter((f) => f.arr > now).sort((a, b) => a.dep - b.dep);
  const rest = all.filter((f) => !lead || !same(f.leg, lead));
  if (!rest.length) return null;
  const day = (d?: string) => { const [, m, n] = (d || '').split('-').map(Number); return m ? `${n} ${t(MONTHS[m - 1])}` : ''; };
  return (
    <Group>
      {rest.slice(0, 3).map((f) => (
        <LineRow
          key={f.key}
          title={`${airportTown(f.leg.fromCode)} → ${airportTown(f.leg.toCode)}`}
          sub={[day(f.leg.date), f.noTimes ? '' : (f.lt.departLocal || f.leg.departTime || '').split(' ')[0], f.leg.carrier].filter(Boolean).join(' · ')}
          end={<AirlineBadge carrier={f.leg.carrier} height={28} orCode />}
          onPress={() => { lightImpact(); router.navigate(routes.flights(f.leg) as never); }}
        />
      ))}
      {rest.length > 3 ? <LineRow key="all" icon="list" title={t('See all {0} flights', { 0: all.length })} onPress={() => { lightImpact(); flightsTab('list'); }} /> : null}
    </Group>
  );
}

/** your flying so far in one big number and three small ones; it opens the Passport. Before the first flight, only its name */
export function FlyingCard({ list, grow }: { list: FlightItem[]; grow?: boolean }) {
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const n = useMemo(() => flyingNumbers(list.map((f) => ({ dep: f.dep, arr: f.arr, from: f.leg.fromCode, to: f.leg.toCode, miles: flightMiles(f.leg) })), now), [list, now]);
  const small = n.flights ? [
    { v: `${fmtNum(n.miles)} mi`, l: t('Distance') },
    { v: n.air, l: t('In the air') },
    { v: fmtNum(n.airports), l: t('Airports') },
  ] : [];
  const white = '#FFFFFF';
  return (
    <BoxIn style={{ flexGrow: grow ? 1 : 0, minHeight: n.flights ? 190 : 128, borderRadius: 24, overflow: 'hidden' }}>
      <PressableBounce
        scaleTo={0.98}
        wrapStyle={{ flex: 1 }}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0B1430' }}
        onPress={() => { lightImpact(); flightsTab('passport'); }}
        accessibilityRole="button"
        accessibilityLabel={[t('Passport'), n.flights ? `${n.flights} ${t('Flights')}` : '', ...small.map((x) => `${x.l} ${x.v}`)].filter(Boolean).join(', ')}
      >
        <Image source={REGIONAL_PHOTO_ASSETS.japan} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" />
        <SmoothShade stops={[[0, 0.15], [0.35, 0.45], [1, 0.95]]} />
        <View style={{ paddingHorizontal: 20, paddingBottom: 16, paddingTop: 16, gap: 8 }}>
          <View>
            <Text style={{ color: white, fontSize: n.flights ? 17 : 27, fontWeight: '900' }} maxFontSizeMultiplier={1.3}>{t('Passport')}</Text>
            {n.flights ? (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ color: white, fontSize: 46, lineHeight: 54, fontWeight: '900', letterSpacing: -1 }} maxFontSizeMultiplier={1.2}>{fmtNum(n.flights)}</Text>
                <Text style={{ color: white, fontSize: 19, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{n.flights === 1 ? t('Flight') : t('Flights')}</Text>
              </View>
            ) : null}
          </View>
          {small.length ? (
            <View style={{ flexDirection: 'row', gap: 14 }}>
              {small.map((x) => (
                <View key={x.l} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
                  <Text style={{ color: white, fontSize: 18, fontWeight: '900' }} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{x.v}</Text>
                  <Text style={{ color: white, fontSize: 14.5, fontWeight: '600' }} maxFontSizeMultiplier={1.2} numberOfLines={1}>{x.l}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </PressableBounce>
    </BoxIn>
  );
}

/** one of the biggest airlines and everywhere it flies, another one each time the app opens; a tap opens the whole map of airlines and
 *  airports (Oliver, 2 Jan 2027: "an interactive route map ... just choosing one randomly") */
export function RoutesCard({ height }: { /** left out, it fills its share of the column */ height?: number }) {
  const [a] = useState(airlineNow);
  const m = useMemo(() => airlineMap(a), [a]);
  const words = t('{n} places', { n: placesWords(a) }), { width } = useWindowDimensions();
  return (
    <BoxIn style={{ ...(height ? { height } : { flex: 1 }), borderRadius: 24, overflow: 'hidden', backgroundColor: '#000000' }}>
      <PressableBounce scaleTo={0.98} wrapStyle={{ flex: 1 }} style={{ flex: 1 }} onPress={() => { lightImpact(); router.push({ pathname: '/airports', params: { airline: a.code } } as never); }} accessibilityRole="button" accessibilityLabel={`${t('Where they fly')}. ${a.name}, ${words}`}>
        {/* on a phone the globe stands below the name, so no airport's plate shows through the words */}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: width < 820 ? 78 : 0 }}>
          <WorldAirportsMap pins={m.pins} ways={m.ways} hubs={Object.keys(a.hubs)} still />
        </View>
        {/* the words at the top: the map's own name stands at the foot */}
        <SmoothShade stops={[[0, 0.9], [0.45, 0], [1, 0]]} />
        <View style={{ padding: 20, paddingTop: 16, gap: 2 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 27, lineHeight: 32, fontWeight: '900', letterSpacing: -0.5 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.3}>{a.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 20, height: 5, borderRadius: 3, backgroundColor: a.line }} />
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{words}</Text>
          </View>
        </View>
      </PressableBounce>
    </BoxIn>
  );
}
