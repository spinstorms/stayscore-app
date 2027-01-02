import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { AIRLINES } from '../../lib/airlineRoutes';
import { airportByCode, airportCountry } from '../../lib/airports';
import { cityPhoto, countryPhoto } from '../../lib/countryPhotos';
import { aroundPhoto, arrivalPhoto } from '../../lib/arrivalPhotos';
import { worldInsights, type Insight } from '../../lib/flightInsights';
import { fmtNum } from '../../lib/format';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { airportTown } from '../../lib/legSlots';
import { planePhotos } from '../../lib/planePhotos';
import { useStayOdds } from '../../lib/store';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { BoxIn, FloatIn, PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { SmoothShade } from '../SmoothShade';

/** the airline's own plane: the copy inside the app, else the one on our website; nothing when there is no photo of that plane */
export function PlanePic({ uris, style }: { uris: readonly string[]; style: StyleProp<ImageStyle> }) {
  const [n, setN] = useState(0);
  return uris[n] ? <Image source={{ uri: uris[n] }} style={style} contentFit="cover" onError={() => setN(n + 1)} /> : null;
}
export const ownPlane = (airline?: string | null, plane?: string | null): string[] => planePhotos(airline, plane).filter((p) => !p.white).map((p) => p.uri);

const town = (c?: string) => airportTown(c) || c || '';
const nameOf = (code?: string) => AIRLINES.find((a) => a.code === code)?.name ?? '';
/** the big number, what it is, and where or whose */
export function wordsOf(i: Insight): [string, string, string] {
  const n = typeof i.n === 'number' ? fmtNum(i.n) : i.n, mi = t('{n} miles', { n }), way = i.way ? t('{from} to {to}', { from: town(i.way[0]), to: town(i.way[1]) }) : '';
  switch (i.k) {
    case 'longest': return [mi, t('Longest flight'), way];
    case 'shortest': return [mi, t('Shortest flight'), way];
    case 'countries': return [n, i.rank === 1 ? t('Most countries') : t('countries'), i.rank === 1 ? nameOf(i.airline) : i.rank ? t('Number {n} on our map', { n: i.rank }) : ''];
    case 'base': return [n, t('places nonstop'), t('from {name}', { name: town(i.at) })];
    case 'since': return [n, t('Founded'), ''];
    case 'places': return [n, t('places nonstop'), t('from {name}', { name: town(i.at) })];
    case 'airlines': return [t('{n} of {all}', { n, all: AIRLINES.length }), t('big airlines fly here'), town(i.at)];
    case 'fleet': return [n, t('Most planes'), nameOf(i.airline)];
    case 'order': return [n, t('Most on order'), nameOf(i.airline)];
    case 'north': return [n, t('Farthest north'), town(i.at)];
    case 'farthest': return [mi, t('Farthest away'), town(i.at)];
    case 'most': return [n, t('flights'), town(i.at)];
    case 'hour': return [n, t('Busiest hour'), t('{n} flights', { n: i.rank ?? 0 })];
    case 'coming': return [n, i.title ?? '', nameOf(i.airline)];
  }
}

type Hotels = ReturnType<typeof useStayOdds>['hotels'];
/** the city itself, then the airline's own plane, then one of our hotels there */
function pictureOf(i: Insight, hotels: Hotels, airline?: string, fresh: (p: unknown) => unknown = (p) => p): unknown {
  if (i.k === 'hour') return undefined;
  const at = airportByCode(i.at ?? i.way?.[1]), who = i.airline ?? airline, a = AIRLINES.find((x) => x.code === who);
  const plane = () => (i.plane ? [ownPlane(who, i.plane)] : (a?.fleet ?? []).map((f) => ownPlane(who, f[0]))).find((u) => u.length && fresh({ uri: u[u.length - 1] }));
  return (at ? fresh(arrivalPhoto(at.lat, at.lng)?.photo.source) : undefined) ?? (at ? fresh(cityPhoto(at.code)) : undefined) ?? plane()
    // the country before a hotel: Bergen had a hotel bedroom over its name (2 Jan 2027)
    ?? (at ? fresh(countryPhoto(airportCountry(at.code) ?? '')) ?? fresh(aroundPhoto(hotels, { lat: at.lat, lng: at.lng })) : undefined)
    // no photo of its own planes: the same kind of plane in plain white, as on the flight card
    ?? (a?.fleet ?? []).map((f) => planePhotos(who, f[0]).map((p) => p.uri)).find((u) => u.length && fresh({ uri: u[u.length - 1] }))
    // never a plain box: one of its home cities
    ?? Object.keys(a?.hubs ?? {}).map((h) => airportByCode(h)).map((h) => (h ? fresh(arrivalPhoto(h.lat, h.lng)?.photo.source) ?? fresh(aroundPhoto(hotels, { lat: h.lat, lng: h.lng })) : undefined)).find(Boolean);
}
function Picture({ of, style }: { of: unknown; style: StyleProp<ImageStyle> }) {
  return Array.isArray(of) ? <PlanePic uris={of as string[]} style={style} /> : of ? <Image source={of as never} style={style} contentFit="cover" /> : null;
}

const TURN = Math.floor(Math.random() * 997);
/** "Did you know?" for people who came for flights: another fact each time the app opens, and the globe behind it */
export function FlightFact({ style, fill }: { style?: StyleProp<ViewStyle>; fill?: boolean }) {
  const { hotels } = useStayOdds(), { colors, isDark } = useThemeColors();
  const i = useMemo(() => { const l = worldInsights().filter((x) => ['longest', 'shortest', 'countries', 'fleet', 'order', 'north'].includes(x.k)); return l[TURN % l.length]; }, []);
  const photo = useMemo(() => pictureOf(i, hotels), [i, hotels]), [n, what, where] = wordsOf(i), text = `${what}: ${where}, ${n}`;
  return (
    <FloatIn style={style}>
      <PressableBounce scaleTo={0.98} wrapStyle={fill ? { flex: 1 } : undefined} onPress={() => { lightImpact(); router.push({ pathname: '/airports', params: i.way ? { way: i.way.join('-'), airline: i.airline } : i.at ? { code: i.at } : { airline: i.airline } } as never); }} accessibilityRole="button" accessibilityLabel={`${t('Did you know?')} ${text}`}
        style={[{ flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 20, borderWidth: 1, overflow: 'hidden', minHeight: 78, backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#E4D6C6' }, fill ? { flex: 1 } : null]}>
        <View style={{ width: fill ? 128 : 84, alignSelf: 'stretch', backgroundColor: '#1D3557' }}><Picture of={photo} style={StyleSheet.absoluteFill as ImageStyle} /></View>
        <View style={{ flex: 1, minWidth: 0, gap: 2, paddingVertical: 11 }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: isDark ? '#FF9D6B' : '#C2410C' }} maxFontSizeMultiplier={1.3}>{t('Did you know?')}</Text>
          <Text style={{ fontSize: 16.5, lineHeight: 21, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{text}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.inkSecondary} style={{ marginRight: 14 }} />
      </PressableBounce>
    </FloatIn>
  );
}

/** photo tiles, one fact each: a big number and a few words, like the hotel insights. A tap shows it on the map. */
export function InsightTiles({ list, airline, onPress, across = 2, height = 132 }: { list: readonly Insight[]; /** whose they are, for its own plane */ airline?: string; onPress?: (i: Insight) => void; across?: number; height?: number }) {
  const { hotels } = useStayOdds();
  // three side by side on a phone: one size that fits them all
  const small = across > 2 && height > 100 && height < 120;
  const tiles = useMemo(() => {
    const used = new Set<string>();
    // never the same photo twice
    const fresh = (p: unknown) => { const k = typeof p === 'number' ? `${p}` : (p as { uri?: string } | undefined)?.uri; if (!k || used.has(k)) return undefined; used.add(k); return p; };
    return list.map((i) => {
      const words = wordsOf(i);
      // its own page has its name on top already
      if (airline && i.airline === airline && words[2] === nameOf(airline)) words[2] = '';
      return { i, words, photo: pictureOf(i, hotels, airline, fresh) };
    });
  }, [list, airline, hotels]);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {tiles.map(({ i, words: [n, what, where], photo }, at) => (
        <BoxIn key={`${i.k}${i.n}`} style={{ flexGrow: 1, flexBasis: `${Math.floor(100 / across) - 4}%` }}>
        <PressableBounce disabled={!onPress || i.k === 'hour'} scaleTo={0.97} wrapStyle={{ flexGrow: 1 }} onPress={() => { lightImpact(); onPress?.(i); }} accessibilityRole={onPress && i.k !== 'hour' ? 'button' : 'text'} accessibilityLabel={[n, what, where].filter(Boolean).join(', ')}
          style={{ flexGrow: 1, minHeight: height, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', padding: 12, backgroundColor: at % 2 ? '#1D3557' : '#14506B' }}>
          <Picture of={photo} style={StyleSheet.absoluteFill as ImageStyle} />
          {photo ? <SmoothShade stops={height < 120 ? [[0, 0.5], [0.1, 0.5], [0.7, 0.8], [1, 0.85]] : [[0, 0.2], [0.15, 0.2], [0.7, 0.8], [1, 0.88]]} /> : null}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: '#FFFFFF', fontSize: small ? 21 : 27, lineHeight: small ? 26 : 32, fontWeight: '900', letterSpacing: -0.7 }} maxFontSizeMultiplier={1.15}>{n}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 20, fontWeight: '800' }} maxFontSizeMultiplier={1.15}>{what}</Text>
          {where ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: '#FFFFFF', fontSize: 14.5, lineHeight: 19, fontWeight: '600' }} maxFontSizeMultiplier={1.15}>{where}</Text> : null}
        </PressableBounce>
        </BoxIn>
      ))}
    </View>
  );
}
