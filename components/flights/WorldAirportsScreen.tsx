import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { hasBoard, boardAirports } from '../../lib/airportBoard';
import { airportMapList } from '../../lib/airportMaps';
import type { Pin } from '../../lib/airportPins';
import { AIRLINE_LOGO_ASSETS } from '../../lib/airlineLogoAssets';
import { AIRLINES, airlineNow, ALLIANCES, another, inAlliance, placesOf, routesOf, type AllianceName, type BigAirline } from '../../lib/airlineRoutes';
import { airportByCode } from '../../lib/airports';
import { BIG_AIRPORTS, RANKED } from '../../lib/bigAirports';
import { airlineInsights, airportFacts, worldInsights, type Insight } from '../../lib/flightInsights';
import { distKm } from '../../lib/flightPath';
import { floatBox } from '../../lib/floatBox';
import { fmtNum } from '../../lib/format';
import { lightImpact } from '../../lib/haptics';
import { useHereAirport } from '../../lib/hereAirport';
import { t } from '../../lib/i18n';
import { useLaptop } from '../../lib/laptop';
import { useRailInsets } from '../../lib/layout';
import { airportTown } from '../../lib/legSlots';
import { PAGE } from '../../lib/palette';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { setMapBottomInset, setMapLeadingInset } from '../../lib/widgetSync';
import { AirlineBadge } from '../AirlineBadge';
import { ChipRow } from '../FitRow';
import { PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { flownBy, planeFacts } from '../../lib/planeTypes';
import { planePhotos, typePhotos } from '../../lib/planePhotos';
import { InsightTiles, ownPlane, PlanePic } from './FlightInsights';
import WorldAirportsMap, { type Way } from './WorldAirportsMap';

const IOS = Platform.OS === 'ios';
/** how far down the folded Duo's clock and the Back button under it reach */
const COLUMN = 232, ROUND = 30;
type Show = 'near' | 'line' | 'group' | 'facts' | 'big' | 'board' | 'map';
const RANK = new Map(BIG_AIRPORTS.map(([c], i) => [c, i]));
const rank = (c: string) => RANK.get(c) ?? 999;
export const pinsOf = (codes: readonly string[]): Pin[] => codes.flatMap((code) => { const a = airportByCode(code); return a ? [{ code, lat: a.lat, lng: a.lng }] : []; });
/** "84.5m", for the plates on the map */
export const BIG_WORDS = (): Record<string, string> => Object.fromEntries(BIG_AIRPORTS.map(([c, n]) => [c, millions(n)]));
const millions = (n: number) => t('{n}m', { n: fmtNum(Number(n.toFixed(n < 100 ? 1 : 0))) });

/** side by side in one alliance most airlines are red or blue: there each has its own step round the colour wheel, next ones far apart */
function groupColor(a: BigAirline): string {
  const g = a.alliance ? inAlliance(a.alliance) : [], h = (g.indexOf(a) * 137.5 + 8) % 360, l = [0.62, 0.72, 0.55][g.indexOf(a) % 3], s = 0.82;
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
/** an airline's airports (its own main ones first, then the busiest) and its routes in its colour */
export function airlineMap(a: BigAirline, color = a.line): { pins: Pin[]; ways: Way[] } {
  const at = new Map(pinsOf(placesOf(a)).map((p) => [p.code, p]));
  const ways = routesOf(a).flatMap(([x, y]): Way[] => {
    const p = at.get(x), q = at.get(y);
    return p && q ? [{ a: p, b: q, color }] : [];
  });
  const hubs = Object.keys(a.hubs);
  return { ways, pins: [...at.values()].sort((p, q) => Number(hubs.includes(q.code)) - Number(hubs.includes(p.code)) || rank(p.code) - rank(q.code)) };
}
/** everywhere the big airlines fly from one airport, each route in its airline's colour */
export function airportRoutes(code: string): { pins: Pin[]; ways: Way[] } {
  const from = pinsOf([code])[0], f = airportFacts(code), to = new Map(pinsOf(f.ways.map((w) => w.to)).map((p) => [p.code, p]));
  return from ? { pins: [from, ...[...to.values()].sort((a, b) => rank(a.code) - rank(b.code))], ways: f.ways.flatMap((w) => { const b = to.get(w.to); return b ? [{ a: from, b, color: w.airline.line }] : []; }) } : { pins: [], ways: [] };
}
export const placesWords = (a: BigAirline) => `${placesOf(a).length}${a.plus ? '+' : ''}`;

/**
 * The world's airlines and airports on one globe (Oliver, 2 Jan 2027: "tap on British Airways and it shows all of the British Airways
 * route on the map ... an interactive route map", "different color lines", and "just choosing one randomly" when it opens).
 */
export default function WorldAirportsScreen() {
  const { code, airline, way, alliance } = useLocalSearchParams<{ code?: string; alliance?: string; airline?: string; /** one route alone, "SIN-JFK" */ way?: string }>();
  const router = useRouter();
  const { isDark } = useThemeColors();
  const c = isDark ? PAGE.dark : PAGE.light;
  const rail = useRailInsets().left;
  const insets = useSafeAreaInsets(), { probe, measure, ...lap } = useLaptop(), { width, height } = useWindowDimensions();
  // the panel stands beside the globe wherever there is room, and never over it
  // (and on a folded Duo held sideways, where there is no height for it under the globe)
  const beside = !lap.on && width > height && (width >= 700 || height < 520), panelW = Math.min(360, Math.round(width * 0.47));
  const [show, setShow] = useState<Show>(code ? 'big' : alliance ? 'group' : airline || way ? 'line' : 'near');
  const [line, setLine] = useState<BigAirline>(() => AIRLINES.find((a) => a.code === airline?.toUpperCase()) ?? airlineNow());
  // the routes from where you are come first, and then the airline that flies most of them (Oliver, 2 Jan 2027)
  const here = useHereAirport(), [chosen, setChosen] = useState(!!airline || !!way);
  const [group, setGroup] = useState<AllianceName>(() => ALLIANCES.find((g) => g === alliance) ?? 'oneworld');
  const [picked, setPicked] = useState<string | null>(code?.toUpperCase() ?? null);
  const focus = picked ?? (show === 'near' ? here : null), home = show === 'near' && focus === here;
  // what the panel has open: the list of airlines, or this one's planes
  const [list, setList] = useState<'airlines' | 'planes' | 'plane' | 'facts' | null>(null);
  const [type, setType] = useState('');
  // one route alone, from an insight
  const [only, setOnly] = useState<[string, string] | null>(() => { const w = way?.toUpperCase().split('-') ?? []; return w.length === 2 && w.every((c) => airportByCode(c)) ? [w[0], w[1]] : null; });
  const [maps, setMaps] = useState<string[]>([]);
  useEffect(() => { let on = true; void airportMapList().then((l) => { if (on) setMaps(Object.keys(l)); }); return () => { on = false; }; }, []);
  const { pins, ways } = useMemo((): { pins: Pin[]; ways: Way[] } => {
    if (only) { const p = pinsOf(only); return { pins: p, ways: p.length === 2 ? [{ a: p[0], b: p[1], color: show === 'line' ? line.line : '#FFC53D' }] : [] }; }
    if (show === 'line') {
      const m = airlineMap(line);
      // an airport tapped: only this airline's routes there
      return picked ? { ...m, ways: m.ways.filter((w) => w.a.code === picked || w.b.code === picked) } : m;
    }
    // any other map: everywhere the big airlines fly from the airport you tapped
    if (focus && show !== 'group') { const m = airportRoutes(focus); if (m.pins.length) return m; }
    if (show === 'group') {
      const all = inAlliance(group).map((a) => airlineMap(a, groupColor(a))), pins = new Map(all.flatMap((m) => m.pins).map((p) => [p.code, p])), ways = all.flatMap((m) => m.ways);
      // an airport tapped: only the alliance's routes there, as with one airline
      return { pins: [...pins.values()].sort((a, b) => rank(a.code) - rank(b.code)), ways: picked ? ways.filter((w) => w.a.code === picked || w.b.code === picked) : ways };
    }
    const codes = show === 'big' || show === 'facts' || show === 'near' ? BIG_AIRPORTS.map(([x]) => x) : show === 'board' ? Object.values(boardAirports()).join(' ').split(' ') : maps;
    return { pins: pinsOf([...codes].sort((a, b) => rank(a) - rank(b))), ways: [] };
  }, [show, line, group, maps, picked, focus, only]);
  const words = useMemo(() => BIG_WORDS(), []);
  const place = BIG_AIRPORTS.findIndex(([x]) => x === focus), [, people, year] = place >= 0 ? BIG_AIRPORTS[place] : [null, null, null];
  const town = focus ? airportTown(focus) : '';
  const at = useMemo(() => (focus ? airportFacts(focus) : null), [focus]);
  const soft = isDark ? '#3A342F' : '#F1EBDF';
  const button = (icon: React.ComponentProps<typeof Ionicons>['name'], name: string, run: () => void, main?: boolean) => (
    <PressableBounce key={name} scaleTo={0.96} wrapStyle={{ flexGrow: 1, flexBasis: 0 }} onPress={() => { lightImpact(); run(); }} accessibilityRole="button"
      style={{ minHeight: 50, borderRadius: 25, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: main ? '#E8501A' : soft }}>
      <Ionicons name={icon} size={19} color={main ? '#FFFFFF' : c.ink} />
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1, fontSize: 16.5, fontWeight: '800', color: main ? '#FFFFFF' : c.ink }} maxFontSizeMultiplier={1.25}>{name}</Text>
    </PressableBounce>
  );
  const close = (run: () => void) => (
    <PressableBounce scaleTo={0.9} hitSlop={6} onPress={() => { lightImpact(); run(); }} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: soft }}>
      <Ionicons name="close" size={19} color={c.ink} />
    </PressableBounce>
  );
  const title = (s: string) => <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ fontSize: 26, lineHeight: 32, fontWeight: '900', letterSpacing: -0.6, color: c.ink }} maxFontSizeMultiplier={1.25}>{s}</Text>;
  const figure = (n: string, s: string) => (
    <View style={{ flexShrink: 1, minWidth: 0 }}>
      <Text style={{ fontSize: 32, lineHeight: 37, fontWeight: '900', letterSpacing: -0.9, color: c.ink }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{n}</Text>
      <Text style={{ fontSize: 15.5, lineHeight: 19, fontWeight: '600', color: c.soft }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{s}</Text>
    </View>
  );
  const tall = beside ? Math.max(200, height - insets.top - insets.bottom - 170) : Math.min(330, Math.round(height * 0.36), Math.max(160, height - COLUMN - 190));
  const logo = (a: BigAirline, h: number) => (AIRLINE_LOGO_ASSETS[a.code] ? <AirlineBadge carrier={a.code} height={h} /> : null);

  const pick = (a: BigAirline) => { setLine(a); setChosen(true); setShow('line'); setPicked(null); setOnly(null); setList(null); };
  const airport = focus ? (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>{title(town && town !== focus ? `${town} ${focus}` : focus)}</View>
        {home ? null : close(() => { setPicked(null); setOnly(null); })}
      </View>
      {people != null ? figure(millions(people), [t('passengers in {year}', { year: year! }), place < RANKED ? t('Number {n} in the world', { n: place + 1 }) : null].filter(Boolean).join(' · ')) : null}
      {at && at.places ? (
        <View style={{ flexDirection: 'row', gap: 20 }}>
          {figure(fmtNum(at.places), t('places nonstop'))}
          {figure(fmtNum(at.airlines), t('big airlines'))}
          {at.far ? figure(t('{n} miles', { n: fmtNum(at.far.miles) }), t('to {name}, the farthest', { name: airportTown(at.far.to) })) : null}
        </View>
      ) : null}
      {/* who flies from here, in the colours on the globe: a tap shows that airline alone */}
      {at && at.who.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {at.who.slice(0, 4).map((a) => (
            <PressableBounce key={a.code} scaleTo={0.95} wrapStyle={{ flexGrow: 1, flexBasis: '45%' }} onPress={() => { lightImpact(); pick(a); }} accessibilityRole="button" accessibilityLabel={a.name} style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: soft }}>
              <View style={{ width: 16, height: 5, borderRadius: 3, backgroundColor: a.line }} />
              <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: c.ink }} maxFontSizeMultiplier={1.2}>{a.name}</Text>
            </PressableBounce>
          ))}
        </View>
      ) : null}
      {hasBoard(focus) || maps.includes(focus) ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {hasBoard(focus) ? button('list', t('Live board'), () => router.push({ pathname: '/airport-board', params: { code: focus } } as never), true) : null}
          {maps.includes(focus) ? button('map', t('Airport map'), () => router.push({ pathname: '/airport-map', params: { code: focus } } as never), !hasBoard(focus)) : null}
        </View>
      ) : null}
    </>
  ) : null;

  const chooser = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}>{title(t('Airlines'))}</View>{close(() => setList(null))}</View>
      <ScrollView style={{ maxHeight: tall }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} showsVerticalScrollIndicator>
        {AIRLINES.map((a) => (
          <PressableBounce key={a.code} scaleTo={0.95} wrapStyle={{ flexGrow: 1, flexBasis: '45%' }} onPress={() => { lightImpact(); pick(a); }} accessibilityRole="button" accessibilityLabel={a.name} accessibilityState={{ selected: a.code === line.code }}
            style={{ height: 58, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: a.code === line.code ? '#E8501A' : isDark ? '#FFFFFF' : '#EADDCD', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 10 }}>
            {AIRLINE_LOGO_ASSETS[a.code] ? <Image source={AIRLINE_LOGO_ASSETS[a.code].src as never} style={{ width: Math.min(120, 24 * AIRLINE_LOGO_ASSETS[a.code].ratio), height: 24 }} contentFit="contain" /> : <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 16, fontWeight: '800', color: '#0F2B33' }} maxFontSizeMultiplier={1.2}>{a.name}</Text>}
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: a.line }} />
          </PressableBounce>
        ))}
      </ScrollView>
    </>
  );
  // its own plane first, then the same type in its maker's colours, then in plain white: never an empty place
  const shot = (name: string) => { const own = ownPlane(line.code, name); return own.length ? own : [...typePhotos(name), ...planePhotos(null, name).map((p) => p.uri)]; };
  const about = type ? planeFacts(type) : {}, flown = type ? flownBy(type) : [], all = flown.reduce((n, x) => n + x.n, 0);
  const plane = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, minWidth: 0 }}>{title(type)}</View>{close(() => setList('planes'))}</View>
      <ScrollView style={{ maxHeight: tall + 40 }} contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', aspectRatio: 16 / 9, maxHeight: 220, borderRadius: 20, overflow: 'hidden', backgroundColor: '#14506B' }}><PlanePic key={line.code + type} uris={shot(type)} style={StyleSheet.absoluteFill as never} /></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 10 }}>
          {about.seats ? figure(fmtNum(about.seats), t('seats')) : null}
          {about.km ? figure(t('{n} miles', { n: fmtNum(Math.round((about.km * 0.621371) / 10) * 10) }), t('Range')) : null}
          {about.since ? figure(String(about.since), t('In service since')) : null}
          {about.kmh ? figure(`${fmtNum(Math.round((about.kmh * 0.621371) / 5) * 5)} mph`, t('Speed')) : null}
          {about.m ? figure(`${fmtNum(Math.round(about.m))} m`, t('Length')) : null}
        </View>
        {flown.length ? (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.25}>{all ? `${t('Flown by')} · ${t('{n} planes', { n: fmtNum(all) })}` : t('on order')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {flown.map(({ airline: a, n, more }) => (
                <PressableBounce key={a.code} scaleTo={0.95} onPress={() => { lightImpact(); pick(a); }} accessibilityRole="button" accessibilityLabel={`${a.name}, ${n ? fmtNum(n) : t('{n} more on order', { n: fmtNum(more) })}`} style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: soft }}>
                  <View style={{ width: 16, height: 5, borderRadius: 3, backgroundColor: a.line }} />
                  <Text style={{ fontSize: 15, fontWeight: '700', color: c.ink }} maxFontSizeMultiplier={1.2}>{a.name}</Text>
                  <Text style={{ fontSize: 15, fontWeight: '900', color: n ? c.ink : c.soft }} maxFontSizeMultiplier={1.2}>{n ? fmtNum(n) : `+${fmtNum(more)}`}</Text>
                </PressableBounce>
              ))}
            </View>
          </View>
        ) : null}
        <Text style={{ fontSize: 13.5, lineHeight: 18, color: c.soft }} maxFontSizeMultiplier={1.25}>{t('From the {n} biggest airlines', { n: AIRLINES.filter((a) => a.fleet).length })} · Wikipedia, CC BY-SA 4.0</Text>
      </ScrollView>
    </>
  );
  const planes = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, minWidth: 0 }}>{title(line.name)}</View>{close(() => setList(null))}</View>
      <ScrollView style={{ maxHeight: tall }} showsVerticalScrollIndicator>
        {(line.fleet ?? []).map(([name, , n, more], i) => {
          const photo = shot(name);
          return (
            <PressableBounce key={name} scaleTo={0.98} onPress={() => { lightImpact(); setType(name); setList('plane'); }} accessibilityRole="button" accessibilityLabel={`${name}, ${n ? fmtNum(n) : t('{n} more on order', { n: fmtNum(more) })}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, borderTopWidth: i ? 1 : 0, borderTopColor: isDark ? '#3A322B' : '#E8DCCB' }}>
              <View style={{ width: 92, height: 52, borderRadius: 10, overflow: 'hidden', backgroundColor: '#14506B' }}><PlanePic key={line.code + name} uris={photo} style={{ width: 92, height: 52 }} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: 17, lineHeight: 22, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.25}>{name}</Text>
                {more ? <Text style={{ fontSize: 15, lineHeight: 19, fontWeight: '600', color: c.soft }} maxFontSizeMultiplier={1.25}>{t('{n} more on order', { n: fmtNum(more) })}</Text> : null}
              </View>
              <Text style={{ fontSize: 24, fontWeight: '900', color: c.ink }} maxFontSizeMultiplier={1.2}>{n ? fmtNum(n) : ''}</Text>
              <Ionicons name="chevron-forward" size={17} color={c.soft} />
            </PressableBounce>
          );
        })}
        <Text style={{ fontSize: 13.5, lineHeight: 18, color: c.soft, paddingTop: 10 }} maxFontSizeMultiplier={1.25}>{['Wikipedia, CC BY-SA 4.0', line.asOf].filter(Boolean).join(' · ')}</Text>
      </ScrollView>
    </>
  );
  const one = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, backgroundColor: line.line }} />
        {/* the logo says the name already */}
        <View style={{ flex: 1, minWidth: 0 }}>{logo(line, 42) ?? title(line.name)}</View>
        <PressableBounce scaleTo={0.94} onPress={() => { lightImpact(); setLine(another(line.code)); }} accessibilityRole="button" accessibilityLabel={t('Another airline')} style={{ width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: soft }}>
          <Ionicons name="shuffle" size={21} color={c.ink} />
        </PressableBounce>
      </View>
      <View style={{ flexDirection: 'row', gap: 20 }}>
        {figure(placesWords(line), t('places'))}
        {line.planes ? figure(fmtNum(line.planes), t('planes')) : null}
        {line.order ? figure(fmtNum(line.order), t('on order')) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {button('list', t('All {n}', { n: AIRLINES.length }), () => setList('airlines'), true)}
        {button('sparkles', t('Insights'), () => setList('facts'))}
        {line.fleet ? button('airplane', t('Planes'), () => setList('planes')) : null}
      </View>
    </>
  );
  const together = (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {ALLIANCES.map((g) => (
          <PressableBounce key={g} scaleTo={0.95} wrapStyle={{ flexGrow: 1, flexBasis: 0 }} onPress={() => { lightImpact(); setGroup(g); }} accessibilityRole="button" accessibilityState={{ selected: g === group }} style={{ minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: g === group ? '#E8501A' : soft }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 16, fontWeight: '800', color: g === group ? '#FFFFFF' : c.ink }} maxFontSizeMultiplier={1.2}>{g}</Text>
          </PressableBounce>
        ))}
      </View>
      {/* which colour is whose: a tap shows that airline alone */}
      <ScrollView style={{ maxHeight: Math.round(tall * 0.6) }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {inAlliance(group).map((a) => (
          <PressableBounce key={a.code} scaleTo={0.95} onPress={() => { lightImpact(); setLine(a); setShow('line'); }} accessibilityRole="button" accessibilityLabel={a.name} style={{ minHeight: 38, borderRadius: 19, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: soft }}>
            <View style={{ width: 16, height: 5, borderRadius: 3, backgroundColor: groupColor(a) }} />
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.ink }} maxFontSizeMultiplier={1.2}>{a.with ? `${a.name} (${AIRLINES.find((x) => x.code === a.with)?.name.split(' ')[0]})` : a.name}</Text>
          </PressableBounce>
        ))}
      </ScrollView>
    </>
  );
  const go = (i: Insight) => {
    setList(null);
    if (i.way) { setPicked(null); setOnly(i.way); if (i.airline) { const a = AIRLINES.find((x) => x.code === i.airline); if (a) { setLine(a); setChosen(true); setShow('line'); } } return; }
    setOnly(null);
    if (i.at) { setPicked(i.at); return; }
    const a = AIRLINES.find((x) => x.code === i.airline);
    if (a) pick(a);
  };
  const world = show === 'facts';
  const facts = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, minWidth: 0 }}>{title(world ? t('Insights') : line.name)}</View>{close(() => setList(null))}</View>
      <ScrollView style={{ maxHeight: tall }} showsVerticalScrollIndicator={false}>
        <InsightTiles list={world ? worldInsights() : airlineInsights(line)} airline={world ? undefined : line.code} onPress={go} />
        <Text style={{ fontSize: 13.5, lineHeight: 18, color: c.soft, paddingTop: 10 }} maxFontSizeMultiplier={1.25}>{t('From the routes of {n} big airlines', { n: AIRLINES.length })} · Wikipedia, CC BY-SA 4.0</Text>
      </ScrollView>
    </>
  );
  const alone = only ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>{logo(line, 30)}{title(t('{from} to {to}', { from: airportTown(only[0]), to: airportTown(only[1]) }))}{pins.length === 2 ? <Text style={{ fontSize: 17, fontWeight: '700', color: c.soft }} maxFontSizeMultiplier={1.25}>{t('{n} miles', { n: fmtNum(Math.round(distKm(pins[0], pins[1]) * 0.621371)) })}</Text> : null}</View>
      {close(() => setOnly(null))}
    </View>
  ) : null;
  const body = list === 'airlines' ? chooser : list === 'planes' ? planes : list === 'plane' ? plane : list === 'facts' ? facts : alone ?? (airport ?? (show === 'line' ? one : show === 'group' ? together : (
    <Text style={{ fontSize: 20, lineHeight: 26, fontWeight: '800', color: c.ink, textAlign: 'center' }} maxFontSizeMultiplier={1.3}>{t('Tap an airport')}</Text>
  )));
  const chips = <ChipRow inOrder items={[{ k: 'near' as Show, name: t('Near you') }, { k: 'line' as Show, name: t('Airlines') }, { k: 'group' as Show, name: t('Alliances') }, { k: 'facts' as Show, name: t('Insights') }, { k: 'big' as Show, name: t('Busiest airports') }, { k: 'board' as Show, name: t('Live boards') }, { k: 'map' as Show, name: t('Airport maps') }]} value={show} onPick={(k) => { if (k === 'line' && !chosen) { const a = here ? airportFacts(here).who[0] : null; if (a) setLine(a); setChosen(true); } setShow(k); setPicked(null); setList(k === 'facts' ? 'facts' : null); setOnly(null); }} />;
  // the lower half of a laptop fold has room for the insights as well
  const panel = <>{list ? null : chips}{body}{lap.on && show === 'line' && !list && !picked ? <InsightTiles list={airlineInsights(line)} airline={line.code} onPress={go} across={4} height={130} /> : null}</>;
  const left = Math.max(12, insets.left + 8), right = Math.max(12, insets.right + 8);
  const [foot, setFoot] = useState(0), [told, setTold] = useState(false);
  // the folded Duo's clock column ends well above the sheet, so the sheet's words take the whole width under it, unless it grows as tall (large text)
  const column = Math.max(insets.left, insets.right) > 40;
  const [free, setUnder] = useState(true), under = !column || free;
  // a phone: a sheet from edge to edge, down to the foot, with the globe over all the rest. An iPad held upright has room for a card over the globe
  const sheet = !lap.on && !beside && width < 700, card = !lap.on && !beside && !sheet, base = Math.max(14, insets.bottom);
  const edge = Math.max(left, rail + 12), side = beside ? edge + panelW + 16 : 0, low = sheet ? foot : card && foot ? foot + base : 0;
  // what the map is told to keep clear: Apple's mark stands over the sheet's round corners
  const clear = sheet || card ? ROUND + 4 : 0, clearSide = beside ? ROUND + 4 : 0;
  useFocusEffect(useCallback(() => {
    if (!IOS) return undefined;
    setMapBottomInset(clear);
    setMapLeadingInset(clearSide);
    // only now the map
    if (beside || lap.on || foot) setTold(true);
    return undefined;
  }, [clear, clearSide, foot, beside, lap.on]));
  useFocusEffect(useCallback(() => () => { if (IOS) { setMapBottomInset(0); setMapLeadingInset(0); } }, []));
  return (
    <>
      <Stack.Screen options={{ title: t('World airports'), headerTitle: '', headerTransparent: IOS, headerStyle: { backgroundColor: IOS ? 'transparent' : '#000000' }, headerTintColor: '#FFFFFF', headerShadowVisible: false, contentStyle: { backgroundColor: '#000000', paddingLeft: 0, paddingRight: 0, paddingBottom: 0 }, ...(IOS ? { scrollEdgeEffects: { top: 'hidden' as const } } : null) }} />
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        {lap.on ? <View ref={probe} collapsable={false} pointerEvents="none" onLayout={measure} style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }} /> : null}
        {/* the globe has everything the panel leaves, and ends out of sight under the panel's round edge: cut off flat above a smaller card, it stood in
            black (Oliver's folded Duo, 2 Jan 2027). Apple draws the whole globe in the middle of its box, whatever it is told to keep clear */}
        <View style={lap.on ? { position: 'absolute', left: 0, right: 0, top: 0, height: lap.fold } : { position: 'absolute', top: 0, right: 0, left: IOS && beside ? side - ROUND : 0, bottom: IOS && low ? low - ROUND : 0 }}>
          {(IOS && !told) || (show === 'near' && !here) ? null : (
            <WorldAirportsMap pins={pins} ways={ways} tell={show === 'line' || show === 'group' || home || only ? undefined : words} picked={picked} onPick={(x) => { setPicked(x); setList(null); setOnly(null); }} hubs={only ? [only[0]] : show === 'line' ? Object.keys(line.hubs) : home && here ? [here] : undefined}
              covered={IOS ? 0 : low} beside={IOS ? 0 : side || rail} />
          )}
        </View>
        {lap.on ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: lap.fold, backgroundColor: c.page, paddingLeft: left, paddingRight: right, paddingTop: 30, gap: 16 }}>{panel}</View>
        ) : beside ? (
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: side, paddingLeft: edge, paddingRight: 16, paddingTop: Math.max(14, column ? insets.top : insets.top + 56), paddingBottom: base, justifyContent: 'center', gap: 14, backgroundColor: c.box, borderTopRightRadius: ROUND, borderBottomRightRadius: ROUND }}>{panel}</View>
        ) : sheet ? (
          <View onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); setFoot(h); if (column && h > height - COLUMN) setUnder(false); }}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 18, paddingLeft: under ? 18 : left + 6, paddingRight: under ? 18 : right + 6, paddingBottom: base + 4, gap: 14, backgroundColor: c.box, borderTopLeftRadius: ROUND, borderTopRightRadius: ROUND }}>{panel}</View>
        ) : (
          <View pointerEvents="box-none" style={{ position: 'absolute', left, right, bottom: base, alignItems: 'center' }}>
            <View onLayout={(e) => setFoot(Math.round(e.nativeEvent.layout.height))} style={{ width: '100%', maxWidth: 560, padding: 16, gap: 14, backgroundColor: c.box, ...floatBox }}>{panel}</View>
          </View>
        )}
      </View>
    </>
  );
}
