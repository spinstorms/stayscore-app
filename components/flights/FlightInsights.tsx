import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import { AIRLINES } from '../../lib/airlineRoutes';
import { airportByCode } from '../../lib/airports';
import { aroundPhoto, arrivalPhoto } from '../../lib/arrivalPhotos';
import type { Insight } from '../../lib/flightInsights';
import { fmtNum } from '../../lib/format';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { airportTown } from '../../lib/legSlots';
import { planePhotos } from '../../lib/planePhotos';
import { useStayOdds } from '../../lib/store';
import { Text } from '../../lib/TText';
import { PressableBounce } from '../Motion';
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
    case 'countries': return [n, t('countries'), i.rank === 1 ? t('{name} flies to the most', { name: nameOf(i.airline) }) : i.rank ? t('Number {n} on our map', { n: i.rank }) : ''];
    case 'base': return [n, t('places nonstop'), t('from {name}', { name: town(i.at) })];
    case 'since': return [n, t('Founded'), ''];
    case 'places': return [n, t('places nonstop'), t('from {name}', { name: town(i.at) })];
    case 'airlines': return [t('{n} of {all}', { n, all: AIRLINES.length }), t('big airlines fly here'), town(i.at)];
    case 'fleet': return [n, t('planes'), t('{name} has the most', { name: nameOf(i.airline) })];
    case 'order': return [n, t('on order'), nameOf(i.airline)];
    case 'north': return [n, t('Farthest north'), town(i.at)];
    case 'farthest': return [mi, t('Farthest away'), town(i.at)];
    case 'most': return [n, t('flights on the board'), town(i.at)];
    case 'hour': return [n, t('Busiest hour'), t('{n} flights', { n: i.rank ?? 0 })];
    case 'coming': return [n, i.title ?? '', nameOf(i.airline)];
  }
}

/** photo tiles, one fact each: a big number and a few words, like the hotel insights. A tap shows it on the map. */
export function InsightTiles({ list, airline, onPress, across = 2, height = 132 }: { list: readonly Insight[]; /** whose they are, for its own plane */ airline?: string; onPress?: (i: Insight) => void; across?: number; height?: number }) {
  const { hotels } = useStayOdds();
  const tiles = useMemo(() => {
    const used = new Set<string>();
    // never the same photo twice
    const fresh = (p: unknown) => { const k = typeof p === 'number' ? `${p}` : (p as { uri?: string } | undefined)?.uri; if (!k || used.has(k)) return undefined; used.add(k); return p; };
    return list.map((i) => {
      const at = airportByCode(i.at ?? i.way?.[1]), who = i.airline ?? airline, a = AIRLINES.find((x) => x.code === who);
      // the city itself, then the airline's own plane, then one of our hotels there
      const plane = () => (i.plane ? [ownPlane(who, i.plane)] : (a?.fleet ?? []).map((f) => ownPlane(who, f[0]))).find((u) => u.length && fresh({ uri: u[u.length - 1] }));
      return { i, words: wordsOf(i), photo: i.k === 'hour' ? undefined : (at ? fresh(arrivalPhoto(at.lat, at.lng)?.photo.source) : undefined) ?? plane() ?? (at ? fresh(aroundPhoto(hotels, { lat: at.lat, lng: at.lng })) : undefined), color: a?.line };
    });
  }, [list, airline, hotels]);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {tiles.map(({ i, words: [n, what, where], photo }, at) => (
        <PressableBounce key={`${i.k}${i.n}`} disabled={!onPress || i.k === 'hour'} scaleTo={0.97} wrapStyle={{ flexGrow: 1, flexBasis: `${Math.floor(100 / across) - 4}%` }} onPress={() => { lightImpact(); onPress?.(i); }} accessibilityRole={onPress && i.k !== 'hour' ? 'button' : 'text'} accessibilityLabel={[n, what, where].filter(Boolean).join(', ')}
          style={{ height, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', padding: 12, backgroundColor: at % 2 ? '#1D3557' : '#14506B' }}>
          {Array.isArray(photo) ? <PlanePic uris={photo as string[]} style={StyleSheet.absoluteFill as ImageStyle} /> : photo ? <Image source={photo as never} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          {photo ? <SmoothShade stops={height < 120 ? [[0, 0.5], [0.1, 0.5], [0.7, 0.8], [1, 0.85]] : [[0, 0.2], [0.15, 0.2], [0.7, 0.8], [1, 0.88]]} /> : null}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: '#FFFFFF', fontSize: 27, lineHeight: 32, fontWeight: '900', letterSpacing: -0.7 }} maxFontSizeMultiplier={1.15}>{n}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 20, fontWeight: '800' }} maxFontSizeMultiplier={1.15}>{what}</Text>
          {where ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: '#FFFFFF', fontSize: 14.5, lineHeight: 19, fontWeight: '600' }} maxFontSizeMultiplier={1.15}>{where}</Text> : null}
        </PressableBounce>
      ))}
    </View>
  );
}
