import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Image as RNImage, Linking, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { hasBoard } from '../../lib/airportBoard';
import { formatInZone } from '../../lib/airports';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { BIG_AIRPORTS, RANKED } from '../../lib/bigAirports';
import { FLAG_IMAGES } from '../../lib/flagImages';
import { airportFacts } from '../../lib/flightInsights';
import { fmtNum } from '../../lib/format';
import { useFares } from '../../lib/flightPrices';
import { lightImpact } from '../../lib/haptics';
import { useHereAirport } from '../../lib/hereAirport';
import { t } from '../../lib/i18n';
import { useLaptop } from '../../lib/laptop';
import { useSideInsetStyle } from '../../lib/layout';
import { airportTown } from '../../lib/legSlots';
import { openMapFrom } from '../../lib/openMap';
import { plugsIn } from '../../lib/packing';
import { PAGE } from '../../lib/palette';
import { nearTo, placeAt, placeFacts, pleasantMonths, usePlaceNow, usePlacePhoto, usePlaceSights, usePlaceYear, type Place } from '../../lib/placeGuide';
import { monthLetter, monthLong } from '../../lib/priceYear';
import { computeStayOdds } from '../../lib/scoring';
import { useStayOdds } from '../../lib/store';
import { Ionicons } from '../../lib/SystemIcon';
import { showTemp, useTempUnit } from '../../lib/temperature';
import { Text } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { arrivalInfo } from '../../lib/travelExtras';
import { ScorePlate } from '../GapChip';
import { LaptopTop } from '../LaptopTop';
import { BoxIn, PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { SmoothShade } from '../SmoothShade';
import { monthNames } from '../WeatherYearCard';
import { AirportInside } from './AirportSheet';
import { NumberBlock, PhotoTile, toneOf } from './Blocks';
import { FareBlock } from './FareBlock';

/** the year as twelve bars on the weather's own yellow: how warm each month is, the good ones dark, the month it is now named */
function YearBlock({ p }: { p: Place }) {
  const y = usePlaceYear(p), unit = useTempUnit(), now = new Date().getMonth();
  if (!y) return null;
  const good = pleasantMonths(y), top = Math.max(...y.high), low = Math.min(...y.high, 0), tall = (v: number) => 14 + Math.round(((v - low) / Math.max(1, top - low)) * 62);
  const c = toneOf('sun', false), wet = y.rain[now] >= 100 ? t('Often rain') : y.rain[now] <= 25 ? t('Mostly dry') : t('Some rain');
  return (
    <BoxIn style={{ borderRadius: 24, padding: 16, gap: 12, backgroundColor: c.bg }}>
      <View>
        <Text style={{ fontSize: 23, lineHeight: 28, fontWeight: '900', letterSpacing: -0.5, color: c.ink }} accessibilityRole="header" maxFontSizeMultiplier={1.3}>{good.length ? t('Best in {months}', { months: monthNames(good) }) : t('Weather through the year')}</Text>
        <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '700', color: c.ink }} maxFontSizeMultiplier={1.3}>{`${monthLong(now)}: ${showTemp(y.high[now])} ${t('by day')}, ${showTemp(y.low[now])} ${t('at night')}. ${wet}`}</Text>
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel={y.high.map((h, m) => `${monthLong(m)} ${showTemp(h)}`).join(', ')} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
        {y.high.map((h, m) => (
          <View key={m} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: c.ink }} numberOfLines={1} maxFontSizeMultiplier={1.05}>{showTemp(h, false).replace(/\D+$/, '')}</Text>
            <View style={{ alignSelf: 'stretch', height: tall(h), borderRadius: 7, backgroundColor: good.includes(m) ? '#0F2B33' : 'rgba(15,43,51,0.28)' }} />
            <Text style={{ fontSize: 13, fontWeight: m === now ? '900' : '700', color: c.ink, textDecorationLine: m === now ? 'underline' : 'none' }} maxFontSizeMultiplier={1.05}>{monthLetter(m)}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 13.5, fontWeight: '600', color: c.ink }} maxFontSizeMultiplier={1.2}>{`${t('Afternoon high')}, °${unit} · Open-Meteo`}</Text>
    </BoxIn>
  );
}

/** what it is like in a place you can fly to: one photo, the weather, what to see, how people talk and pay, and where to stay. `?code=SCL` */
export default function PlaceScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const p = useMemo(() => placeAt(code), [code]);
  const router = useRouter(), navigation = useNavigation(), { isDark } = useThemeColors(), c = isDark ? PAGE.dark : PAGE.light;
  const { width } = useWindowDimensions(), side = useSideInsetStyle(), lap = useLaptop(), room = Math.min(1100, width - side.paddingLeft - side.paddingRight - 32), wide = room >= 700;
  const now = usePlaceNow(p), sights = usePlaceSights(p), top = usePlacePhoto(p), { hotels } = useStayOdds();
  const here = useHereAirport(), fares = useFares(here, p?.code);
  const at = useMemo(() => (p ? airportFacts(p.code) : null), [p]), facts = p ? placeFacts(p.iso) : null, arrive = p ? arrivalInfo(p.country, null) : null;
  const stays = useMemo(() => (p ? hotels.filter((h) => nearTo(p, h)).map((h) => ({ h, s: computeStayOdds(h).greatStayOdds ?? 0 })).sort((a, b) => b.s - a.s) : []), [hotels, p]);
  if (!p) return <View style={{ flex: 1, backgroundColor: c.page }} />;
  const big = BIG_AIRPORTS.findIndex(([x]) => x === p.code), people = big >= 0 ? BIG_AIRPORTS[big] : null, plugs = plugsIn(p.iso);
  const head = (
    <BoxIn style={[{ overflow: 'hidden', justifyContent: 'flex-end', padding: 18, backgroundColor: '#1D3557' }, lap.on ? { flex: 1 } : { height: wide ? 300 : 236, borderRadius: 26 }]}>
      {top.photo ? <Image source={top.photo as never} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <SmoothShade stops={[[0, 0], [0.4, 0], [0.85, 0.66], [1, 0.74]]} />
      <Text style={{ color: '#FFFFFF', fontSize: 44, lineHeight: 49, fontWeight: '900', letterSpacing: -1.4 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header" maxFontSizeMultiplier={1.15}>{p.town}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {FLAG_IMAGES[p.iso] ? <RNImage source={{ uri: FLAG_IMAGES[p.iso] }} style={{ width: 24, height: 24, borderRadius: 12 }} /> : null}
        <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800', flexShrink: 1 }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t(p.country)}</Text>
      </View>
    </BoxIn>
  );
  const title = (s: string, more?: { word: string; run: () => void }) => (
    <BoxIn style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
      <Text style={{ flex: 1, fontSize: 23, lineHeight: 28, fontWeight: '900', letterSpacing: -0.5, color: c.ink }} accessibilityRole="header" maxFontSizeMultiplier={1.3}>{s}</Text>
      {more ? (
        <PressableBounce scaleTo={0.95} hitSlop={8} onPress={() => { lightImpact(); more.run(); }} accessibilityRole="button" style={{ minHeight: 42, borderRadius: 21, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.box }}>
          <Ionicons name="map" size={17} color={c.ink} />
          <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.2}>{more.word}</Text>
        </PressableBounce>
      ) : null}
    </BoxIn>
  );
  const onMap = () => openMapFrom(navigation as never, { bounds: [p.lat - 0.25, p.lat + 0.25, p.lng - 0.25, p.lng + 0.25].map((x) => x.toFixed(4)).join(',') }, `/place?code=${p.code}`);
  const row = (kids: React.ReactNode, key?: string) => <View key={key} style={{ flexDirection: 'row', gap: 10 }}>{kids}</View>;
  const know: [React.ComponentProps<typeof Ionicons>['name'], string, string][] = [];
  if (facts) {
    know.push(['chatbubbles', t('Language'), facts.languages.join(', ')], ['cash', t('Money'), facts.money.join(', ')]);
    if (plugs) know.push(['flash', t('Plugs'), t('Type {letters}', { letters: plugs })]);
    know.push(['car', t('Driving'), facts.left ? t('On the left') : t('On the right')]);
    if (arrive) know.push(['wallet', t('Tipping'), arrive.tipping], ['call', t('Emergency'), arrive.emergency]);
  }
  const seen = (sights ?? []).filter((x) => x.photo && x.id !== top.sight).slice(0, 6), per = wide ? 3 : 2;
  const lines = <T,>(l: T[], n: number): T[][] => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <Stack.Screen options={{ title: p.town, headerTitle: '' }} />
      <ScrollView style={[{ flex: 1 }, lap.body]} contentContainerStyle={{ width: '100%', maxWidth: 1132, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 60, gap: 12 }}>
        {lap.on ? null : head}
        {row(<>
          {now ? <NumberBlock tone="sun" big icon={now.icon as never} n={showTemp(now.tempC)} word={t('now')} /> : null}
          {p.zone ? <NumberBlock big n={formatInZone(new Date(), p.zone).split(' ')[0]} word={t('the time there')} /> : null}
          {facts?.hello && !wide ? null : facts?.hello ? <NumberBlock big n={facts.hello} word={t('Hello')} /> : null}
        </>)}
        {fares ? <>{title(t('Flights'))}<FareBlock fares={fares} home={airportTown(here!)} /></> : null}
        <YearBlock p={p} />
        {seen.length ? title(t('What to see'), { word: t('Map'), run: onMap }) : null}
        {lines(seen, per).map((l, i) => row(<>{l.map((x) => <PhotoTile key={x.id} photo={{ uri: x.photo }} name={x.name} sub={x.about ?? undefined} height={wide ? 170 : 132} onPress={() => void Linking.openURL(x.url).catch(() => undefined)} />)}</>, `s${i}`))}
        {know.length ? title(t('Good to know')) : null}
        {facts?.hello && !wide ? <NumberBlock tone="flights" big n={facts.hello} word={`${t('Hello')} · ${facts.languages[0]}`} /> : null}
        {know.length ? (
          <BoxIn style={{ borderRadius: 24, backgroundColor: c.box, paddingHorizontal: 16, flexDirection: wide ? 'row' : 'column', flexWrap: wide ? 'wrap' : 'nowrap' }}>
            {know.map(([icon, k, v], i) => (
              <View key={k} accessible style={{ width: wide ? '50%' : '100%', flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 58, paddingVertical: 9, borderTopWidth: i >= (wide ? 2 : 1) ? StyleSheet.hairlineWidth : 0, borderColor: isDark ? '#4A4038' : '#E9E0D2' }}>
                <Ionicons name={icon} size={22} color={c.ink} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 14.5, lineHeight: 18, fontWeight: '600', color: c.soft }} maxFontSizeMultiplier={1.3}>{k}</Text>
                  <Text style={{ fontSize: 17.5, lineHeight: 23, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.3}>{v}</Text>
                </View>
              </View>
            ))}
          </BoxIn>
        ) : null}
        {title(t('The airport'))}
        <Text style={{ marginTop: -8, fontSize: 16, lineHeight: 21, fontWeight: '600', color: c.soft }} maxFontSizeMultiplier={1.3}>{`${p.airport} · ${p.code}`}</Text>
        {row(<>
          {people ? <NumberBlock tone="flights" grow={1.4} n={t('{n}m', { n: fmtNum(Number(people[1].toFixed(people[1] < 100 ? 1 : 0))) })} word={big < RANKED ? t('people a year, no. {n}', { n: big + 1 }).replace(/ (\d+)$/, '\u00a0$1') : t('people a year')} /> : null}
          {at?.places ? <NumberBlock tone={people ? 'plain' : 'flights'} n={fmtNum(at.places)} word={t('places nonstop')} /> : null}
          {at?.airlines ? <NumberBlock n={fmtNum(at.airlines)} word={t('big airlines')} /> : null}
        </>)}
        {at?.far ? <NumberBlock n={t('{n} miles', { n: fmtNum(at.far.miles) })} word={t('to {name}, the farthest', { name: airportTown(at.far.to) })} /> : null}
        <AirportInside code={p.code} />
        {hasBoard(p.code) ? (
          <BoxIn>
          <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); router.push({ pathname: '/airport-board', params: { code: p.code } } as never); }} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' }}>
            <Text style={{ fontSize: 17.5, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.3}>{t('Live board')}</Text>
          </PressableBounce>
          </BoxIn>
        ) : null}
        {stays.length ? title(t('Where to stay')) : null}
        {lines(stays.slice(0, wide ? 3 : 2), per).map((l, i) => row(<>{l.map(({ h, s }) => (
          <View key={h.id} style={{ flex: 1, minWidth: 0 }}>
            <PhotoTile photo={resolveHotelPhotoSource(h.id, h.thumbnail)} name={h.name} height={wide ? 190 : 156} onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id } })} />
            {s ? <View pointerEvents="none" style={{ position: 'absolute', top: 10, right: 10 }}><ScorePlate value={s} size={20} /></View> : null}
          </View>
        ))}</>, `h${i}`))}
        {stays.length > 2 ? (
          <BoxIn>
          <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); router.push({ pathname: '/explore', params: { q: p.town } } as never); }} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: c.box }}>
            <Text style={{ fontSize: 16.5, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.3}>{t('All {n} hotels', { n: stays.length })}</Text>
          </PressableBounce>
          </BoxIn>
        ) : null}
        {seen.length ? <Text style={{ fontSize: 13.5, lineHeight: 18, color: c.soft }} maxFontSizeMultiplier={1.25}>{t('Sights from {name}', { name: 'Wikipedia' })}, CC BY-SA 4.0</Text> : null}
      </ScrollView>
      <LaptopTop lap={lap}>{head}</LaptopTop>
    </View>
  );
}
