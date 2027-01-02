import { usePullUp } from './PullUp';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, FlatList, Image as RNImage, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { airlineColour, warmColour } from '../../lib/airlineBrand';
import { hasBoard, boardAirports } from '../../lib/airportBoard';
import { airportMapList } from '../../lib/airportMaps';
import type { Pin } from '../../lib/airportPins';
import { AIRLINE_LOGO_ASSETS } from '../../lib/airlineLogoAssets';
import { AIRLINES, airlineNow, ALLIANCES, another, inAlliance, placesOf, routesOf, type AllianceName, type BigAirline } from '../../lib/airlineRoutes';
import { airportByCode, airportCountry, estimateFlightMinutes } from '../../lib/airports';
import { arrivalPhoto } from '../../lib/arrivalPhotos';
import { BIG_AIRPORTS, RANKED } from '../../lib/bigAirports';
import { airlineInsights, airportFacts, worldInsights, type Insight } from '../../lib/flightInsights';
import { cityPhoto } from '../../lib/countryPhotos';
import { hoursText } from '../../lib/flightLengths';
import { distKm } from '../../lib/flightPath';
import { floatBox } from '../../lib/floatBox';
import { fmtNum } from '../../lib/format';
import { lightImpact } from '../../lib/haptics';
import { useHereAirport } from '../../lib/hereAirport';
import { t } from '../../lib/i18n';
import { useLaptop } from '../../lib/laptop';
import { useRailInsets } from '../../lib/layout';
import { airportTown } from '../../lib/legSlots';
import { PAGE, PICKED } from '../../lib/palette';
import { placeAt, placeFacts, usePlaceNow, usePlacePhoto, usePlaceSights } from '../../lib/placeGuide';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { Ionicons } from '../../lib/SystemIcon';
import { showTemp } from '../../lib/temperature';
import { useRouteFares } from '../../lib/flightPrices';
import { FareBlock } from './FareBlock';
import { TurnHint } from './TurnHint';
import { FLAG_IMAGES } from '../../lib/flagImages';
import { Text } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { useScreenStatusBar } from '../../lib/useScreenStatusBar';
import Stars from './Stars';
import { setMapBottomInset, setMapLeadingInset } from '../../lib/widgetSync';
import { AirlineBadge } from '../AirlineBadge';
import { ChipRow } from '../FitRow';
import { BoxIn, PressableBounce, SlideIn } from '../Motion';
import { Image } from '../SafeImage';
import { flownBy, planeFacts } from '../../lib/planeTypes';
import { planePhotos, typePhotos } from '../../lib/planePhotos';
import { NumberBlock, PhotoTile } from './Blocks';
import { SmoothShade } from '../SmoothShade';
import { InsightTiles, ownPlane, PlanePic } from './FlightInsights';
import WorldAirportsMap, { type Way } from './WorldAirportsMap';

const IOS = Platform.OS === 'ios';
/** how far down the folded Duo's clock and the Back button under it reach */
const COLUMN = 232, ROUND = 30;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const FADE = require('../../assets/images/shade/fade-bottom.png') as number;
/** "A350-1000" says it all beside a photo of it */
const shortPlane = (n: string) => n.replace(/^(Airbus|Boeing) /, '');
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
  // an open Android foldable is nearly square: the page beside the globe there too, or the globe is a third of the screen with nothing round it
  const beside = !lap.on && ((width > height && (width >= 700 || height < 520)) || (width >= 800 && width > height * 0.9)), panelW = Math.min(360, Math.round(width * 0.47));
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
  const ranked = BIG_AIRPORTS.findIndex(([x]) => x === focus), [, people, year] = ranked >= 0 ? BIG_AIRPORTS[ranked] : [null, null, null];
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
  const small = (s: string) => <Text style={{ fontSize: 17, lineHeight: 21, fontWeight: '800', color: c.ink }} accessibilityRole="header" maxFontSizeMultiplier={1.25}>{s}</Text>;
  const figure = (n: string, s: string) => (
    <View style={{ flexShrink: 1, minWidth: 0 }}>
      <Text style={{ fontSize: 32, lineHeight: 37, fontWeight: '900', letterSpacing: -0.9, color: c.ink }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{n}</Text>
      <Text style={{ fontSize: 15.5, lineHeight: 19, fontWeight: '600', color: c.soft }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{s}</Text>
    </View>
  );
  const tall = beside ? Math.max(200, height - insets.top - insets.bottom - 170) : Math.min(330, Math.round(height * 0.36), Math.max(160, height - COLUMN - 190));
  // beside the globe a page fills its column from top to bottom (Oliver, 2 Jan 2027, on the open Duo: "consider the space"); under it, it stops short of the globe
  const left = Math.max(12, insets.left + 8), right = Math.max(12, insets.right + 8);
  const [told, setTold] = useState(false);
  // close to the ground or the whole globe (WorldAirportsAtlas says)
  const [nearGround, setNearGround] = useState(false), onClose = useCallback((v: boolean | null) => { if (v !== null) setNearGround(v); }, [setNearGround]);
  // the folded Duo's clock column ends well above the sheet, so the sheet's words take the whole width under it, unless it grows as tall (large text)
  const column = Math.max(insets.left, insets.right) > 40;
  const [free, setUnder] = useState(true);
  // a phone: a sheet from edge to edge, down to the foot, with the globe over all the rest. An iPad held upright has room for a card over the globe
  const sheet = !lap.on && !beside && width < 700, card = !lap.on && !beside && !sheet, base = IOS ? Math.max(12, insets.bottom - 12) : insets.bottom + 10, lowH = Math.round(height * 0.5);
  // the card under the globe pulls up to just under the way back
  // always dark behind: the clock was black on black on a folded Duo (2 Jan 2027)
  useScreenStatusBar('light');
  const pageOf = [show, picked, only?.join('-'), list, line.code, type].join('|');
  const pull = usePullUp({ on: sheet || card, low: lowH, high: height - (column ? 20 : Math.max(insets.top, 12) + 60) - base, page: pageOf }), { foot, up } = pull, under = !column || (free && !up);
  const padX = [16, 16];
  const bleed = (sheet || card) && !home ? { marginLeft: -padX[0], marginRight: -padX[1], borderTopLeftRadius: ROUND, borderTopRightRadius: ROUND } : { borderRadius: 22 };
  const own = show === 'line' && !list && !picked && !only, paint = airlineColour(line.code), ground = own ? paint : c.box;
  const [lastBig, setLastBig] = useState(-1);
  // the globe keeps at least half of every screen: on a closed Duo it had less than a third (Oliver, 2 Jan 2027: "the map should be bigger"). What does not fit scrolls
  const half = lowH, short = height < 760;
  const fits = (h: number) => (beside ? { flex: 1 } : sheet || card ? { flexGrow: 0, flexShrink: 1 } : { maxHeight: h });
  const logo = (a: BigAirline, h: number) => (AIRLINE_LOGO_ASSETS[a.code] ? <AirlineBadge carrier={a.code} height={h} /> : null);

  const pick = (a: BigAirline) => { setLine(a); setChosen(true); setShow('line'); setPicked(null); setOnly(null); setList(null); };
  // the place the panel is about: the airport tapped, or where one route lands
  const place = useMemo(() => placeAt(only ? only[1] : focus), [only, focus]), now = usePlaceNow(place), { photo: view, sight: overIt } = usePlacePhoto(place), sights = usePlaceSights(beside && only ? place : null), known = place ? placeFacts(place.iso) : null;
  const open = (code: string) => router.push({ pathname: '/place', params: { code } } as never);
  // everything under the chips moves together: the numbers used to slide away under the airport's name (Oliver's Fold, 2 Jan 2027). The cross stays
  const wide = (sheet || card) && !home;
  const flow = (h: number, all: React.ReactNode, shut?: () => void) => (
    <View style={[fits(h), wide ? { marginTop: -16, marginLeft: -padX[0], marginRight: -padX[1], borderTopLeftRadius: ROUND, borderTopRightRadius: ROUND, overflow: 'hidden' } : { borderRadius: 22, overflow: 'hidden' }]}>
      <ScrollView key={pageOf} {...pull.scroll} contentContainerStyle={[{ gap: 12 }, wide ? { paddingLeft: padX[0], paddingRight: padX[1] } : null]} showsVerticalScrollIndicator={false}>{all}</ScrollView>
      {shut ? <View style={{ position: 'absolute', top: 12, right: 12 }}>{close(shut)}</View> : null}
    </View>
  );
  // a photo from edge to edge at the top of the sheet, with the big words on it
  const head = (photo: unknown, big: string, small: string, high: number, pic?: React.ReactNode) => (
    <BoxIn style={[bleed, { height: high, overflow: 'hidden', justifyContent: 'flex-end', padding: 16, backgroundColor: '#14506B' }]}>
      {pic ?? (photo ? <Image source={photo as never} style={StyleSheet.absoluteFill} contentFit="cover" /> : null)}
      <SmoothShade stops={[[0, 0], [0.35, 0], [0.85, 0.66], [1, 0.74]]} />
      <Text style={{ color: '#FFFFFF', fontSize: big.length > 4 ? 30 : 46, lineHeight: big.length > 4 ? 35 : 50, fontWeight: '900', letterSpacing: -1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header" maxFontSizeMultiplier={1.15}>{big}</Text>
      {small ? <Text style={{ color: '#FFFFFF', fontSize: 17, lineHeight: 21, fontWeight: '800' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{small}</Text> : null}
    </BoxIn>
  );
  const weather = now ? <NumberBlock onSheet tone="sun" icon={now.icon as never} n={showTemp(now.tempC)} word={t('now')} onPress={place ? () => open(place.code) : undefined} /> : null;
  // towns with a photo of their own that you reach nonstop: the near ones, or from a far corner of the world any
  const trips = useMemo(() => {
    if (!focus || !at) return { near: false, list: [] as { code: string; min: number; photo: unknown }[] };
    const all = at.ways.flatMap(({ to }) => { const a = airportByCode(to), photo = a ? cityPhoto(to) ?? arrivalPhoto(a.lat, a.lng)?.photo.source : null, min = estimateFlightMinutes(focus, to); return photo && min ? [{ code: to, min, photo: photo as unknown }] : []; });
    const seen = new Set<string>([airportTown(focus)]), one = all.sort((x, y) => rank(x.code) - rank(y.code)).filter((x) => { const n = airportTown(x.code); if (seen.has(n)) return false; seen.add(n); return true; });
    const near = one.filter((x) => x.min <= 180);
    return near.length >= 3 ? { near: true, list: near.slice(0, 3) } : { near: false, list: one.slice(0, 3) };
  }, [focus, at]);
  const airport = focus ? flow(tall + 30 + 112, <>
      {head(view, focus, [town === focus ? '' : town, place?.country ? t(place.country) : ''].filter(Boolean).join(', '), beside ? 200 : short ? 78 : home ? 112 : 136)}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {people != null ? <NumberBlock onSheet tone="flights" grow={1.5} n={millions(people)} word={ranked < RANKED ? t('people a year, no. {n}', { n: ranked + 1 }).replace(/ (\d+)$/, '\u00a0$1') : t('passengers in {year}', { year: year! })} /> : null}
          {at?.places ? <NumberBlock onSheet tone={people != null ? 'plain' : 'flights'} n={fmtNum(at.places)} word={t('places nonstop')} style={people != null && !isDark ? { backgroundColor: soft } : undefined} /> : null}
          {weather}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {button('compass', t('About {place}', { place: town || focus }), () => open(focus), true)}
          {hasBoard(focus) ? button('list', t('Live board'), () => router.push({ pathname: '/airport-board', params: { code: focus } } as never)) : maps.includes(focus) ? button('map', t('Airport map'), () => router.push({ pathname: '/airport-map', params: { code: focus } } as never)) : null}
        </View>
        {trips.list.length > 1 ? (
          <View style={{ gap: 8 }}>
            {small(trips.near ? t('Within 3 hours') : t('Nonstop from here'))}
            <View style={{ flexDirection: 'row', gap: 8 }}>{trips.list.map((x) => <PhotoTile key={x.code} photo={x.photo} name={airportTown(x.code)} sub={hoursText(x.min * 60000)} height={88} onPress={() => { setPicked(x.code); setList(null); setOnly(null); }} />)}</View>
          </View>
        ) : null}
        {/* who flies from here, in the colours on the globe: a tap shows that airline alone */}
        {at && at.who.length > 1 ? (
          <View style={{ gap: 8 }}>
            {small(t('{n} big airlines', { n: fmtNum(at.airlines) }))}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {at.who.slice(0, 4).map((a) => (
                <PressableBounce key={a.code} scaleTo={0.95} wrapStyle={{ flexGrow: 1, flexBasis: '45%' }} onPress={() => { lightImpact(); pick(a); }} accessibilityRole="button" accessibilityLabel={a.name} style={{ minHeight: 42, borderRadius: 21, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: soft }}>
                  <View style={{ width: 16, height: 5, borderRadius: 3, backgroundColor: a.line }} />
                  <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: c.ink }} maxFontSizeMultiplier={1.2}>{a.name}</Text>
                </PressableBounce>
              ))}
            </View>
          </View>
        ) : null}
        {at?.far ? <NumberBlock onSheet n={t('{n} miles', { n: fmtNum(at.far.miles) })} word={t('to {name}, the farthest', { name: airportTown(at.far.to) })} style={isDark ? undefined : { backgroundColor: soft }} onPress={() => { const far = at.far!.to; setOnly([focus, far]); setPicked(null); }} /> : null}
        {hasBoard(focus) && maps.includes(focus) ? <View style={{ flexDirection: 'row' }}>{button('map', t('Airport map'), () => router.push({ pathname: '/airport-map', params: { code: focus } } as never))}</View> : null}
    </>, home ? undefined : () => { setPicked(null); setOnly(null); }) : null;

  const chooser = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}>{title(t('Airlines'))}</View>{close(() => setList(null))}</View>
      <ScrollView {...pull.scroll} style={fits(tall)} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} showsVerticalScrollIndicator>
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
  const quiet = isDark ? undefined : { backgroundColor: soft };
  const plane = flow(tall + 10 + 172, <>
      {head(null, type, '', beside ? 240 : short ? 120 : 172, <PlanePic key={line.code + type} uris={shot(type)} style={StyleSheet.absoluteFill as never} />)}
        {about.seats || about.kmh ? <View style={{ flexDirection: 'row', gap: 10 }}>
          {about.seats ? <NumberBlock onSheet tone="flights" big n={fmtNum(about.seats)} word={t('seats')} /> : null}
          {about.kmh ? <NumberBlock onSheet tone="flights" big n={fmtNum(Math.round((about.kmh * 0.621371) / 5) * 5)} word={t('miles an hour')} /> : null}
        </View> : null}
        {about.m || about.since || about.km ? <View style={{ flexDirection: 'row', gap: 10 }}>
          {about.m ? <NumberBlock onSheet n={`${fmtNum(Math.round(about.m))} m`} word={about.m >= 24 ? t('as long as {n} buses', { n: Math.round(about.m / 11.2) }) : t('Length')} style={quiet} /> : null}
          {about.since ? <NumberBlock onSheet n={String(about.since)} word={t('In service since')} style={quiet} /> : null}
          {about.km ? <NumberBlock onSheet n={fmtNum(Math.round((about.km * 0.621371) / 10) * 10)} word={t('miles in one go')} style={quiet} /> : null}
        </View> : null}
        {flown.length ? (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.25}>{all ? t('Who flies it, and how many they have') : t('on order')}</Text>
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
    </>, () => setList('planes'));
  const planes = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, minWidth: 0 }}>{title(line.name)}</View>{close(() => setList(null))}</View>
      <ScrollView {...pull.scroll} style={fits(tall)} showsVerticalScrollIndicator>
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
  const go = (i: Insight) => {
    setList(null);
    if (i.way) { setPicked(null); setOnly(i.way); if (i.airline) { const a = AIRLINES.find((x) => x.code === i.airline); if (a) { setLine(a); setChosen(true); setShow('line'); } } return; }
    setOnly(null);
    if (i.at) { setPicked(i.at); return; }
    const a = AIRLINES.find((x) => x.code === i.airline);
    if (a) pick(a);
  };
  const fleet = [...(line.fleet ?? [])].filter((x) => x[2]).sort((x, y) => y[2] - x[2]), white = { color: '#FFFFFF' } as const;
  const onBrand = (name: string, run: () => void, main?: boolean) => { const hot = main && !warmColour(paint), bg = hot ? '#E8501A' : main ? '#FFFFFF' : 'rgba(255,255,255,0.2)', ink = main && !hot ? '#0F2B33' : '#FFFFFF'; return (
    <PressableBounce key={name} scaleTo={0.96} wrapStyle={{ flexGrow: 1, flexBasis: 0 }} onPress={() => { lightImpact(); run(); }} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 25, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 16.5, fontWeight: '800', color: ink }} maxFontSizeMultiplier={1.25}>{name}</Text>
    </PressableBounce>
  ); };
  // the airline in its own colour: how far it goes, and its own planes (Oliver chose it on 2 Jan 2027)
  const tight = short && !beside && !lap.on;
  const one = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row' }}>{logo(line, tight ? 32 : 40) ?? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={[white, { fontSize: 26, lineHeight: 32, fontWeight: '900', letterSpacing: -0.6 }]} maxFontSizeMultiplier={1.25}>{line.name}</Text>}</View>
        <PressableBounce scaleTo={0.94} onPress={() => { lightImpact(); setLine(another(line.code)); }} accessibilityRole="button" accessibilityLabel={t('Another airline')} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' }}>
          <Ionicons name="shuffle" size={21} color="#FFFFFF" />
        </PressableBounce>
      </View>
      <ScrollView {...pull.scroll} style={fits(Math.min(tall, 232) + 66)} contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
      {/* a closed Duo: the number and its words on one line, so the planes under them are seen whole */}
      {tight ? (
        <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Text style={[white, { fontSize: 38, lineHeight: 42, fontWeight: '900', letterSpacing: -1.4 }]} maxFontSizeMultiplier={1.1}>{placesWords(line)}</Text>
          <Text style={[white, { flex: 1, minWidth: 0, fontSize: 18, lineHeight: 22, fontWeight: '800' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.15}>{t('places you can fly to')}</Text>
        </View>
      ) : <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={[white, { fontSize: 62, lineHeight: 66, fontWeight: '900', letterSpacing: -2.4 }]} maxFontSizeMultiplier={1.1}>{placesWords(line)}</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[white, { fontSize: 19, lineHeight: 23, fontWeight: '800' }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>{t('places you can fly to')}</Text>
          {line.planes ? <Text style={[white, { fontSize: 15.5, lineHeight: 20, fontWeight: '700' }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>{[t('{n} planes', { n: fmtNum(line.planes) }), line.order ? t('{n} more on order', { n: fmtNum(line.order) }) : null].filter(Boolean).join(', ')}</Text> : null}
        </View>
      </View>}
      <ScrollView horizontal={tight} scrollEnabled={tight} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', flexWrap: tight ? 'nowrap' : 'wrap', gap: 8 }}>
          {(beside ? fleet : fleet.slice(0, card ? 8 : 4)).map(([name, , n]) => (
            <PhotoTile key={name} style={tight ? { width: 168, flexGrow: 0, flexBasis: 168 } : { flexBasis: card ? '22%' : '45%' }} height={beside ? 108 : tight ? 84 : card ? 116 : 92} name={shortPlane(name)} sub={t('{n} planes', { n: fmtNum(n) })} onPress={() => { setType(name); setList('plane'); }}><PlanePic key={line.code + name} uris={shot(name)} style={StyleSheet.absoluteFill as never} /></PhotoTile>
          ))}
        </View>
        {beside || !fleet.length ? <InsightTiles list={airlineInsights(line)} airline={line.code} onPress={go} height={112} /> : null}
      </ScrollView>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {onBrand(t('All {n}', { n: AIRLINES.length }), () => setList('airlines'), true)}
        {beside ? null : onBrand(t('Insights'), () => setList('facts'))}
        {line.fleet ? onBrand(t('Planes'), () => setList('planes')) : null}
      </View>
    </>
  );
  // the busiest airports in order, each with a bar to measure it by (Oliver, 2 Jan 2027: "when you click on busiest airports, I feel like it should list them as well")
  const most = BIG_AIRPORTS[0][1];
  const ranking = (
    <>
      {small(t('Passengers in {year}', { year: BIG_AIRPORTS[0][2] }))}
      <FlatList
        {...pull.scroll}
        style={fits(tall)} data={BIG_AIRPORTS as unknown as [string, number, number][]} keyExtractor={(x) => x[0]} initialScrollIndex={Math.max(0, Math.min(BIG_AIRPORTS.length - 4, lastBig))} getItemLayout={(_, i) => ({ length: 58, offset: 58 * i, index: i })} initialNumToRender={12}
        renderItem={({ item: [x, n], index: i }) => {
          const iso = airportCountry(x), on = i === lastBig, name = airportTown(x) || x;
          return (
            <PressableBounce scaleTo={0.98} onPress={() => { lightImpact(); setLastBig(i); setPicked(x); setOnly(null); }} accessibilityRole="button" accessibilityLabel={`${i + 1}, ${name} ${x}, ${millions(n)}`} style={{ height: 58, borderRadius: 16, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: on ? PICKED[isDark ? 'dark' : 'light'].bg : 'transparent' }}>
              <Text style={{ width: 30, textAlign: 'center', fontSize: 18, fontWeight: '900', color: c.ink }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>{i + 1}</Text>
              {iso && FLAG_IMAGES[iso] ? <RNImage source={{ uri: FLAG_IMAGES[iso] }} style={{ width: 30, height: 30, borderRadius: 15 }} /> : null}
              <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                <Text numberOfLines={1} style={{ fontSize: 17, lineHeight: 20, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.15}>{name} <Text style={{ fontWeight: '600', color: c.soft }}>{x}</Text></Text>
                <View style={{ height: 7, borderRadius: 4, width: `${Math.max(6, Math.round((n / most) * 100))}%`, backgroundColor: isDark ? '#2FA3A8' : '#0B6E73' }} />
              </View>
              <Text style={{ minWidth: 62, textAlign: 'right', fontSize: 18, fontWeight: '900', color: c.ink }} numberOfLines={1} maxFontSizeMultiplier={1.15}>{millions(n)}</Text>
            </PressableBounce>
          );
        }}
      />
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
      <ScrollView {...pull.scroll} style={fits(Math.round(tall * 0.6))} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {inAlliance(group).map((a) => (
          <PressableBounce key={a.code} scaleTo={0.95} onPress={() => { lightImpact(); setLine(a); setShow('line'); }} accessibilityRole="button" accessibilityLabel={a.name} style={{ minHeight: 38, borderRadius: 19, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: soft }}>
            <View style={{ width: 16, height: 5, borderRadius: 3, backgroundColor: groupColor(a) }} />
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.ink }} maxFontSizeMultiplier={1.2}>{a.with ? `${a.name} (${AIRLINES.find((x) => x.code === a.with)?.name.split(' ')[0]})` : a.name}</Text>
          </PressableBounce>
        ))}
      </ScrollView>
    </>
  );
  const world = show === 'facts';
  const facts = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, minWidth: 0 }}>{title(world ? t('Insights') : line.name)}</View>{close(() => setList(null))}</View>
      <ScrollView {...pull.scroll} style={fits(tall)} showsVerticalScrollIndicator={false}>
        <InsightTiles list={world ? worldInsights() : airlineInsights(line)} airline={world ? undefined : line.code} onPress={go} />
        <Text style={{ fontSize: 13.5, lineHeight: 18, color: c.soft, paddingTop: 10 }} maxFontSizeMultiplier={1.25}>{t('From the routes of {n} big airlines', { n: AIRLINES.length })} · Wikipedia, CC BY-SA 4.0</Text>
      </ScrollView>
    </>
  );
  // a route shown the other way round (Perth to London) has the prices from its own first town, or from the other where we have none
  const { fares, turned } = useRouteFares(only?.[0], only?.[1]);
  const alone = only ? flow(tall + 200, <>
      {head(view, t('{from} to {to}', { from: airportTown(only[0]), to: airportTown(only[1]) }), [pins.length === 2 ? t('{n} miles', { n: fmtNum(Math.round(distKm(pins[0], pins[1]) * 0.621371)) }) : null, hoursText((estimateFlightMinutes(only[0], only[1]) ?? 0) * 60000), show === 'line' ? line.name : null].filter(Boolean).join(' · '), beside ? 220 : short ? 112 : 150)}
      {fares ? <FareBlock onSheet fares={fares} home={turned ? airportTown(only[1]) : undefined} /> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {weather}
        {known ? <NumberBlock onSheet n={known.hello ?? known.languages[0]} word={known.hello ? known.languages[0] : t('Language')} style={quiet} grow={1.4} onPress={() => open(only[1])} /> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>{button('compass', t('About {place}', { place: airportTown(only[1]) }), () => open(only[1]), true)}</View>
      {/* beside the globe there is room for what you would see there (never a half empty page) */}
      {beside && sights?.length ? (
        <>
          {small(t('What to see'))}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {sights.filter((x) => x.photo && x.id !== overIt).slice(0, 6).map((x) => <PhotoTile key={x.id} style={{ flexBasis: '45%' }} height={108} photo={{ uri: x.photo }} name={x.name} onPress={() => open(only[1])} />)}
          </View>
        </>
      ) : null}
    </>, () => setOnly(null)) : null;
  const body = list === 'airlines' ? chooser : list === 'planes' ? planes : list === 'plane' ? plane : list === 'facts' ? facts : alone ?? (airport ?? (show === 'line' ? one : show === 'group' ? together : show === 'big' ? ranking : (
    <Text style={{ fontSize: 20, lineHeight: 26, fontWeight: '800', color: c.ink, textAlign: 'center' }} maxFontSizeMultiplier={1.3}>{t('Tap an airport')}</Text>
  )));
  const chips = <ChipRow inOrder items={[{ k: 'near' as Show, name: t('Near you') }, { k: 'line' as Show, name: t('Airlines') }, { k: 'group' as Show, name: t('Alliances') }, { k: 'facts' as Show, name: t('Insights') }, { k: 'big' as Show, name: t('Busiest airports') }, { k: 'board' as Show, name: t('Live boards') }, { k: 'map' as Show, name: t('Airport maps') }]} value={show} onPick={(k) => { if (k === 'line' && !chosen) { const a = here ? airportFacts(here).who[0] : null; if (a) setLine(a); setChosen(true); } setShow(k); setPicked(null); setList(k === 'facts' ? 'facts' : null); setOnly(null); }} />;
  // the lower half of a laptop fold has room for the insights as well
  const panel = <>{list || ((picked || only) && !beside && !lap.on) ? null : chips}{body}{lap.on && show === 'line' && !list && !picked ? <InsightTiles list={airlineInsights(line)} airline={line.code} onPress={go} across={4} height={130} /> : null}</>;
  const edge = Math.max(left, rail + 12), side = beside ? edge + panelW + 16 : 0, low = foot && (sheet || card) ? foot + base : 0;
  // the page floats over the globe like every other window over a map, with the globe running on behind it (Oliver, 2 Jan 2027: "the side screen ... is not
  // floating", "then the map might have a gap behind it, so you need to adjust the map"). Apple draws the globe in the middle of its box, so beside the page
  // the box reaches as far past the right of the screen as the page covers on the left. Over a card at the foot that cannot be done (Apple turns the globe to
  // make up for the room, past the Pole): there the globe ends behind the card and melts into the dark round it. Close to the ground
  // there is no globe to turn, so there the map fills the screen (Oliver, 2 Jan 2027: "there are fake blackness areas ... beneath it")
  const deep = IOS && low > 0 && nearGround, clear = deep ? low + 4 : low ? ROUND + 4 : 0, clearSide = beside ? side + 2 : 0;
  useFocusEffect(useCallback(() => {
    if (!IOS) return undefined;
    setMapBottomInset(clear);
    setMapLeadingInset(clearSide);
    // only now the map
    if (beside || lap.on || foot) setTold(true);
    return undefined;
  }, [clear, clearSide, foot, beside, lap.on, setTold]));
  useFocusEffect(useCallback(() => () => { if (IOS) { setMapBottomInset(0); setMapLeadingInset(0); } }, []));
  return (
    <>
      <Stack.Screen options={{ title: t('World airports'), headerTitle: '', headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, headerTintColor: '#FFFFFF', headerShadowVisible: false, contentStyle: { backgroundColor: '#000000', paddingLeft: 0, paddingRight: 0, paddingBottom: 0 }, ...(IOS ? { scrollEdgeEffects: { top: 'hidden' as const } } : null) }} />
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        {lap.on ? <View ref={probe} collapsable={false} pointerEvents="none" onLayout={measure} style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }} /> : null}
        {IOS && low ? <Stars height={low + ROUND} /> : null}
        <View style={lap.on ? { position: 'absolute', left: 0, right: 0, top: 0, height: lap.fold } : { position: 'absolute', top: 0, left: 0, right: IOS ? -side : 0, bottom: IOS && low && !deep ? low - ROUND : 0 }}>
          {(IOS && !told) || (show === 'near' && !here) ? null : (
            <WorldAirportsMap pins={pins} ways={ways} tell={show === 'line' || show === 'group' || home || only ? undefined : words} picked={picked} onPick={(x) => { setPicked(x); setList(null); setOnly(null); }} hubs={only ? [only[0]] : show === 'line' ? Object.keys(line.hubs) : home && here ? [here] : undefined}
              covered={IOS ? 0 : low} beside={IOS ? 0 : side || rail} past={side} under={deep ? low + 4 : 0} onClose={low ? onClose : undefined} />
          )}
          {IOS && low && !deep ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: ROUND }}><RNImage source={FADE} resizeMode="stretch" tintColor="#000000" style={{ width: '100%', height: ROUND }} /></View> : null}
        </View>
        {only || (show === 'near' && !here) ? null : <TurnHint left={side} bottom={lap.on ? height - lap.fold + 16 : beside ? 26 : low + 16} />}
        {lap.on ? (
          <SlideIn from="bottom" style={{ position: 'absolute', left, right, bottom: base, top: lap.fold + 14, backgroundColor: own ? ground : c.page, padding: 16, gap: 14, ...floatBox }}>{panel}</SlideIn>
        ) : beside ? (
          <SlideIn from="left" style={{ position: 'absolute', left: edge, top: column ? Math.max(12, insets.top) : insets.top + 56, bottom: base, width: panelW + 16, padding: 14, gap: 14, backgroundColor: ground, ...floatBox }}>{panel}</SlideIn>
        ) : (
          <SlideIn from="bottom" pointerEvents="box-none" style={{ position: 'absolute', left: sheet && under ? 12 : left, right: sheet && under ? 12 : right, bottom: base }}>
            <Animated.View onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); pull.onLayout(h); if (column && !up && h <= half && h > height - COLUMN) setUnder(false); }}
              {...pull.handlers} style={{ width: '100%', maxHeight: pull.maxHeight, padding: 16, gap: 14, backgroundColor: ground, ...floatBox }}>{panel}{pull.grip}</Animated.View>
          </SlideIn>
        )}
      </View>
    </>
  );
}
