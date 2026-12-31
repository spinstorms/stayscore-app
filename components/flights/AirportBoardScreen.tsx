import { Image as ExpoImage } from 'expo-image';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Linking, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useOnline } from '../../lib/network';
import { askBoard, askBoardAirports, boardAirports, boardKept, dayThere, flightNo, hasBoard, hm, lateBy, matches, type Board, type BoardRow } from '../../lib/airportBoard';
import { airportByCode, airportCountry } from '../../lib/airports';
import { countryPhoto } from '../../lib/countryPhotos';
import { FLIGHT_COLORS, LATE_MIN, VERY_LATE_MIN } from '../../lib/flightColors';
import { lightImpact, selectionTick } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { useLaptop } from '../../lib/laptop';
import { useAdaptiveLayout, useSideInsetStyle } from '../../lib/layout';
import { airportTown } from '../../lib/legSlots';
import { PAGE, PICKED, TAP } from '../../lib/palette';
import { Ionicons } from '../../lib/SystemIcon';
import { Text, TextInput } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { AirlineBadge } from '../AirlineBadge';
import { LaptopTop } from '../LaptopTop';
import { PressableBounce } from '../Motion';
import { SmoothShade } from '../SmoothShade';

type Way = 'D' | 'A';
/** a picture of the city itself where the country's one shows another place (the Eiffel Tower is not in Lyon) */
const CITY: Record<string, string> = { LYS: 'lyon', HAM: 'hamburg', GVA: 'geneva', TLV: 'tel-aviv' };
const boardPhoto = (code: string, iso: string) => (CITY[code] ? { uri: `https://stayodds.com/assets/places/${CITY[code]}.webp` } : countryPhoto(iso));
/** some airports write easyJet by its three letters; tickets and flight searches use the two */
const SOLD_AS: Record<string, string> = { EZY: 'U2', EJU: 'EC', EZS: 'DS' };
/** one company under several codes: the same logo */
const FAMILY: Record<string, string> = { EC: 'U2', DS: 'U2', W4: 'W6', W9: 'W6' };
/** words on a light box have to be darker than the same colour on a map */
const AMBER = { light: '#A85A00', dark: '#FFB454' }, RED = { light: '#C0271E', dark: '#FF8A80' };
const ISO: Record<string, string> = { Norway: 'NO', Finland: 'FI', Sweden: 'SE', Taiwan: 'TW', Netherlands: 'NL', France: 'FR', Germany: 'DE', Switzerland: 'CH', Israel: 'IL' };
/** "Oslo", and "Oslo Torp" for a city's second airport: two buttons never say the same */
function nameOf(code: string): string {
  const town = airportTown(code), mates = Object.values(boardAirports()).join(' ').split(' ');
  if (mates.find((x) => airportTown(x) === town) === code) return town;
  const full = airportByCode(code)?.name ?? town;
  return full.split(' ').slice(0, town.split(' ').length + 1).join(' ');
}
const isoOf = (code: string) => ISO[Object.entries(boardAirports()).find(([, v]) => v.split(' ').includes(code))?.[0] ?? ''] ?? '';

/** every flight leaving and landing at an airport that gives its list away (Oliver, 31 Dec 2026, from the drawing he approved) */
export default function AirportBoardScreen() {
  const { code: asked, mine } = useLocalSearchParams<{ code?: string; /** your own flight, picked out in the list */ mine?: string }>();
  const code = String(asked ?? '').toUpperCase();
  return (
    <>
      <Stack.Screen options={{ title: t('Airport boards'), headerTitle: '' }} />
      {/^[A-Z]{3}$/.test(code) ? <OneBoard key={code} code={code} mine={mine} /> : <Airports />}
    </>
  );
}

function useBoard(code: string) {
  const [b, setB] = useState<Board | null>(() => boardKept(code));
  const [state, setState] = useState<'asking' | 'ok' | 'none'>('asking');
  const ask = useCallback(async () => {
    const got = await askBoard(code);
    setB(got ?? boardKept(code));
    setState(got || boardKept(code) ? 'ok' : 'none');
  }, [code]);
  const online = useOnline();
  // new every two minutes while you look at it, never behind another page or app, and at once when the internet is back
  useFocusEffect(useCallback(() => {
    if (!online && !boardKept(code)) { setState('none'); return undefined; }
    void ask();
    const id = setInterval(() => { if (AppState.currentState === 'active') void ask(); }, 120_000);
    const back = AppState.addEventListener('change', (s) => { if (s === 'active') void ask(); });
    return () => { clearInterval(id); back.remove(); };
  }, [ask, online, code]));
  return { b, state, ask };
}

const ownNo = (mine?: string) => (mine ?? '').toUpperCase().replace(/\s/g, '');
const isOwn = (r: BoardRow, own: string) => r.f === own || !!r.n?.includes(own);

function OneBoard({ code, mine }: { code: string; mine?: string }) {
  const { isDark } = useThemeColors();
  const c = isDark ? PAGE.dark : PAGE.light;
  const { width, height } = useAdaptiveLayout();
  const side = useSideInsetStyle(), lap = useLaptop(); // only to measure: the page is already padded by app/_layout
  const room = width - side.paddingLeft - side.paddingRight, both = room >= 640;
  const { b, state, ask } = useBoard(code);
  const [picked, setWay] = useState<Way | null>(null);
  // your own flight lands here: open on that side
  const own = ownNo(mine), way = picked ?? (b && own && !b.D.some((r) => isOwn(r, own)) && b.A.some((r) => isOwn(r, own)) ? 'A' : 'D');
  const [typed, setTyped] = useState('');
  const town = nameOf(code);
  const head = (
    <Head code={code} town={town} b={b} height={lap.on ? undefined : both ? Math.min(210, height * 0.27) : 214} />
  );
  const search = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, borderRadius: 23, paddingHorizontal: 15, backgroundColor: c.box }}>
      <Ionicons name="search" size={18} color={isDark ? TAP.dark : TAP.light} />
      <TextInput value={typed} onChangeText={setTyped} placeholder={t('City or flight number')} placeholderTextColor={c.soft} autoCorrect={false} autoCapitalize="none" returnKeyType="done" clearButtonMode="while-editing" style={{ flex: 1, height: 46, paddingVertical: 0, color: c.ink, fontSize: 16.5, fontWeight: '600' }} />
    </View>
  );
  const list = (w: Way, top?: React.ReactElement) => (
    <List key={w} rows={b?.[w] ?? []} way={w} zone={b?.zone} typed={typed} mine={mine} dark={isDark} state={state} ask={ask} top={top} />
  );
  const pick = (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {(['D', 'A'] as const).map((w) => {
        const on = w === way;
        return (
          <PressableBounce key={w} scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => { selectionTick(); setWay(w); }} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? TAP.light : c.box }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: on ? '#FFFFFF' : c.ink }} maxFontSizeMultiplier={1.3}>{w === 'D' ? t('Leaving') : t('Landing')}</Text>
          </PressableBounce>
        );
      })}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <View style={[{ flex: 1 }, lap.body]}>
        {both ? (
          <View style={{ flex: 1, width: '100%', maxWidth: 1400, alignSelf: 'center', paddingHorizontal: 14, paddingTop: 10, gap: 12 }}>
            {lap.on ? null : head}
            {search}
            <View style={{ flex: 1, flexDirection: 'row', gap: 14 }}>
              {(['D', 'A'] as const).map((w) => (
                <View key={w} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, gap: 8 }}>
                  <Text style={{ fontSize: 21, fontWeight: '900', letterSpacing: -0.3, color: c.ink }} accessibilityRole="header">{w === 'D' ? t('Leaving') : t('Landing')}</Text>
                  {list(w)}
                </View>
              ))}
            </View>
          </View>
        ) : list(way, <View style={{ gap: 12, paddingBottom: 12 }}>{lap.on ? null : head}{pick}{search}</View>)}
      </View>
      <LaptopTop lap={lap}>{head}</LaptopTop>
    </View>
  );
}

function Head({ code, town, b, height }: { code: string; town: string; b: Board | null; /** none: it fills the top half */ height?: number }) {
  const iso = airportCountry(code) || isoOf(code), pct = b?.left ? Math.round((100 * b.left[1]) / b.left[0]) : null;
  const credit = t('Flight data from {name}', { name: '|' }).split('|');
  const wide = useWindowDimensions().width >= 600; // a phone gives the name its own line, clear of the plate
  const name = <Text style={{ color: '#FFFFFF', fontSize: 36, lineHeight: 41, fontWeight: '900', letterSpacing: -0.9 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.2} accessibilityRole="header">{town === code ? code : `${town} ${code}`}</Text>;
  return (
    <View style={[{ borderRadius: height ? 26 : 0, overflow: 'hidden', justifyContent: 'flex-end', padding: 16, backgroundColor: '#1D3557' }, height ? { height } : { flex: 1 }]}>
      {iso ? <ExpoImage source={boardPhoto(code, iso)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" transition={200} /> : null}
      <SmoothShade stops={[[0, 0], [0.4, 0.05], [0.8, 0.62], [1, 0.72]]} />
      {wide ? null : name}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {wide ? name : null}
          {/* the airports' own condition: their name with a link, close to the flights and easy to see. Never remove it */}
          {b ? (
            <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 22, fontWeight: '600' }} maxFontSizeMultiplier={1.3} accessibilityRole="link" onPress={() => void Linking.openURL(b.url).catch(() => undefined)} suppressHighlighting>
              {credit[0]}<Text style={{ textDecorationLine: 'underline' }}>{b.by}</Text>{credit[1]}
            </Text>
          ) : null}
        </View>
        {pct != null ? (
          <View accessible accessibilityLabel={`${pct}% ${t('left on time')}`} style={{ backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 17, paddingHorizontal: 13, paddingVertical: 7, alignItems: 'center' }}>
            <Text style={{ fontSize: 27, lineHeight: 32, fontWeight: '900', letterSpacing: -0.6, color: '#E8501A' }} maxFontSizeMultiplier={1.15}>{pct}%</Text>
            <Text style={{ fontSize: 13, lineHeight: 16, fontWeight: '700', color: '#4A443C' }} maxFontSizeMultiplier={1.15}>{t('left on time')}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function List({ rows, way, zone, typed, mine, dark, state, ask, top }: { rows: BoardRow[]; way: Way; zone?: string; typed: string; mine?: string; dark: boolean; state: 'asking' | 'ok' | 'none'; ask: () => Promise<void>; top?: React.ReactElement }) {
  const c = dark ? PAGE.dark : PAGE.light;
  const [pulling, setPulling] = useState(false), online = useOnline();
  const own = ownNo(mine);
  // your own flight first, the rest by the clock
  const shown = useMemo(() => { const f = rows.filter((r) => matches(r, typed, airportTown(r.to))); return own ? [...f.filter((r) => isOwn(r, own)), ...f.filter((r) => !isOwn(r, own))] : f; }, [rows, typed, own]);
  const today = zone ? dayThere(zone) : '';
  return (
    <FlatList
      style={{ flex: 1 }}
      data={shown}
      keyExtractor={(r) => `${r.f} ${r.s}`}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      initialNumToRender={12}
      windowSize={9}
      refreshing={pulling}
      onRefresh={() => { setPulling(true); void ask().finally(() => setPulling(false)); }}
      contentContainerStyle={{ paddingHorizontal: top ? 16 : 0, paddingTop: top ? 10 : 0, paddingBottom: 120 }}
      ListHeaderComponent={top}
      ListEmptyComponent={
        <View style={{ borderRadius: 24, backgroundColor: c.box, padding: 26, alignItems: 'center', gap: 14 }}>
          {state === 'asking' && !rows.length ? <ActivityIndicator color={dark ? TAP.dark : TAP.light} /> : (
            <>
              <Text style={{ color: c.ink, fontSize: 17, lineHeight: 23, fontWeight: '700', textAlign: 'center' }}>{state === 'none' ? t(online ? 'The airport is not answering just now' : 'Your phone has no internet just now') : typed.trim() ? t('No flight like that here') : t('No more flights today')}</Text>
              {state === 'none' && online ? (
                <Pressable onPress={() => { lightImpact(); void ask(); }} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 46, borderRadius: 23, paddingHorizontal: 24, justifyContent: 'center', backgroundColor: TAP.light, opacity: pressed ? 0.8 : 1 })}>
                  <Text style={{ color: '#FFFFFF', fontSize: 16.5, fontWeight: '800' }}>{t('Try again')}</Text>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      }
      renderItem={({ item, index }) => <Row r={item} way={way} dark={dark} mine={!!own && isOwn(item, own)} first={index === 0} last={index === shown.length - 1} tomorrow={!!today && item.s.slice(0, 10) > today} />}
    />
  );
}

const Row = React.memo(function Row({ r, way, dark, mine, first, last, tomorrow }: { r: BoardRow; way: Way; dark: boolean; mine: boolean; first: boolean; last: boolean; tomorrow: boolean }) {
  const router = useRouter();
  const c = dark ? PAGE.dark : PAGE.light, late = lateBy(r), k = dark ? 'dark' : 'light';
  const color = r.x || late >= VERY_LATE_MIN ? RED[k] : late >= LATE_MIN ? AMBER[k] : null;
  const now = r.d ?? r.e, moved = !!now && !!color && !r.x;
  const town = airportTown(r.to), box = way === 'D' ? r.g : r.b ?? r.g;
  const boxName = way === 'D' || !r.b ? t('Gate') : t('Belt');
  const gone = r.x ? t('Cancelled') : r.d ? (way === 'D' ? t('Departed') : t('Landed')) : tomorrow ? t('Tomorrow') : null;
  const airline = /^([A-Z]{3}|[A-Z0-9]{2})(?=\d)/.exec(r.f)?.[1] ?? '', sold = SOLD_AS[airline] ?? airline, add = sold + r.f.slice(airline.length);
  return (
    <Pressable
      onPress={() => { lightImpact(); router.push({ pathname: Platform.OS === 'ios' ? '/my-flights' : '/flights', params: { add: '1', f: add } } as never); }}
      accessibilityRole="button"
      accessibilityLabel={[hm(now && (moved || r.d) ? now : r.s), town, flightNo(r.f), gone, r.x ? null : moved ? t('{n} min late', { n: late }) : null, box ? `${boxName} ${box}` : null, mine ? t('Your flight') : null].filter(Boolean).join(', ')}
      accessibilityHint={t('Adds this flight to yours')}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: mine ? (dark ? PICKED.dark.bg : PICKED.light.bg) : c.box, opacity: pressed ? 0.7 : 1,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderColor: dark ? '#3A332D' : '#E9E0D2',
        borderTopLeftRadius: first ? 24 : 0, borderTopRightRadius: first ? 24 : 0, borderBottomLeftRadius: last ? 24 : 0, borderBottomRightRadius: last ? 24 : 0,
      })}
    >
      <View style={{ width: 74 }}>
        {moved ? <Text style={{ fontSize: 14, lineHeight: 17, color: c.soft, textDecorationLine: 'line-through', fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.15}>{hm(r.s)}</Text> : null}
        <Text style={{ fontSize: 20, lineHeight: 25, fontWeight: '800', letterSpacing: -0.4, color: color ?? c.ink, fontVariant: ['tabular-nums'], textDecorationLine: r.x ? 'line-through' : 'none' }} maxFontSizeMultiplier={1.15}>{hm((moved || r.d) && now ? now : r.s)}</Text>
        {gone ? <Text style={{ fontSize: 13.5, lineHeight: 17, fontWeight: '700', color: r.x ? RED[k] : c.soft }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.1}>{gone}</Text> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={{ fontSize: 19, lineHeight: 23, fontWeight: '800', letterSpacing: -0.3, color: c.ink }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{town || flightNo(r.f)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <AirlineBadge carrier={airline ? `${FAMILY[sold] ?? sold} 1` : r.f} height={20} maxWidth={84} />
          <Text style={{ flexShrink: 1, fontSize: 14.5, lineHeight: 19, color: c.soft, fontWeight: '600' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{flightNo(r.f)}</Text>
        </View>
      </View>
      {box ? (
        <View style={{ minWidth: 54, maxWidth: 92, borderRadius: 13, paddingHorizontal: 9, paddingTop: 5, paddingBottom: 6, alignItems: 'center', backgroundColor: dark ? '#F5F2EC' : '#0F2B33' }}>
          <Text style={{ fontSize: 11.5, lineHeight: 14, fontWeight: '700', color: dark ? '#4A443C' : '#C9D6DA' }} maxFontSizeMultiplier={1.1}>{boxName}</Text>
          <Text style={{ fontSize: 18, lineHeight: 22, fontWeight: '900', color: dark ? '#0F2B33' : '#FFFFFF' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.1}>{box}</Text>
        </View>
      ) : null}
    </Pressable>
  );
});

/** the airports there are, a picture for each country's biggest and the rest by name */
function Airports() {
  const router = useRouter();
  const { isDark } = useThemeColors();
  const c = isDark ? PAGE.dark : PAGE.light;
  const { width } = useAdaptiveLayout();
  const side = useSideInsetStyle(), lap = useLaptop(); // only to measure: the page is already padded by app/_layout
  // the row measures itself: beside the Duo's clock column a page has less room than its insets say
  const [room, setRoom] = useState(() => Math.min(1100, width - side.paddingLeft - side.paddingRight - 32));
  const cols = room >= 860 ? 4 : room >= 560 ? 3 : 2, w = Math.floor((room - 1 - 12 * (cols - 1)) / cols); // a hair to spare: Android rounds each tile up to a whole dot, and the last one dropped a line
  const [, again] = useState(0);
  const [typed, setTyped] = useState('');
  useEffect(() => { void askBoardAirports().then(() => again((n) => n + 1)); }, []);
  const open = (code: string) => { lightImpact(); router.push({ pathname: '/airport-board', params: { code } } as never); };
  const all = Object.entries(boardAirports()).map(([country, v]) => ({ country, codes: v.split(' ').filter(Boolean) }));
  const flat = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').toLowerCase();
  const fits = (code: string, country: string) => !typed.trim() || flat(`${nameOf(code)} ${airportByCode(code)?.name ?? ''} ${code} ${t(country)}`).includes(flat(typed.trim()));
  const found = all.map((a) => ({ country: a.country, code: a.codes[0] })).filter((x) => x.code && fits(x.code, x.country));
  // half folded on a table the first airport fills the top half, so its photo is not there twice
  const top = lap.on ? found[0] : undefined, tiles = top ? found.slice(1) : found;
  // never one tile alone at the end: what is over goes first, wider
  const over = tiles.length % cols, wideW = over ? Math.floor((room - 1 - 12 * (over - 1)) / over) : w, high = Math.round(w * 0.74);
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <ScrollView style={[{ flex: 1 }, lap.body]} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 1132, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 120, gap: 14 }}>
        <Text style={{ fontSize: 31, lineHeight: 37, fontWeight: '900', letterSpacing: -0.8, color: c.ink }} accessibilityRole="header">{t('Airport boards')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderRadius: 24, paddingHorizontal: 15, backgroundColor: c.box }}>
          <Ionicons name="search" size={18} color={isDark ? TAP.dark : TAP.light} />
          <TextInput value={typed} onChangeText={setTyped} placeholder={t('City or airport')} placeholderTextColor={c.soft} autoCorrect={false} returnKeyType="done" clearButtonMode="while-editing" style={{ flex: 1, height: 48, paddingVertical: 0, color: c.ink, fontSize: 16.5, fontWeight: '600' }} />
        </View>
        <View onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {tiles.map(({ country, code }, i) => { const tw = i < over ? wideW : w; return (
            <PressableBounce key={code} scaleTo={0.97} wrapStyle={{ width: tw }} onPress={() => open(code)} accessibilityRole="button" accessibilityLabel={`${nameOf(code)} ${code}`} style={{ width: tw, height: high, borderRadius: 24, overflow: 'hidden', justifyContent: 'flex-end', padding: 13, backgroundColor: '#1D3557' }}>
              <ExpoImage source={boardPhoto(code, ISO[country])} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" transition={200} />
              <SmoothShade stops={[[0, 0], [0.42, 0], [0.85, 0.62], [1, 0.66]]} />
              <Text style={{ color: '#FFFFFF', fontSize: 22, lineHeight: 26, fontWeight: '900', letterSpacing: -0.4 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{nameOf(code)}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '600' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t(country)}</Text>
            </PressableBounce>
          ); })}
        </View>
        {all.map(({ country, codes }) => {
          const rest = codes.slice(1).filter((x) => fits(x, country)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
          if (!rest.length) return null;
          return (
            <View key={country} style={{ gap: 9, marginTop: 6 }}>
              <Text style={{ fontSize: 20, fontWeight: '900', letterSpacing: -0.3, color: c.ink }} accessibilityRole="header">{t(country)}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {rest.map((x) => (
                  <Pressable key={x} onPress={() => open(x)} accessibilityRole="button" accessibilityLabel={`${nameOf(x)} ${x}`} style={({ pressed }) => ({ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: c.box, opacity: pressed ? 0.7 : 1 })}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: c.ink }} maxFontSizeMultiplier={1.3}>{nameOf(x)}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
        {!found.length && !all.some((a) => a.codes.some((x) => fits(x, a.country))) ? <Text style={{ fontSize: 16.5, lineHeight: 23, color: c.soft, textAlign: 'center', paddingVertical: 24 }}>{t('No free board for that airport yet')}</Text> : null}
      </ScrollView>
      <LaptopTop lap={lap}>
        <Pressable disabled={!top} onPress={() => { if (top) open(top.code); }} accessibilityRole="button" accessibilityLabel={top ? `${nameOf(top.code)} ${top.code}` : t('Airport boards')} style={{ flex: 1, justifyContent: 'flex-end', padding: 18 }}>
          <ExpoImage source={top ? boardPhoto(top.code, ISO[top.country]) : countryPhoto('NO')} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
          {top ? (
            <>
              <SmoothShade stops={[[0, 0], [0.5, 0], [0.88, 0.62], [1, 0.66]]} />
              <Text style={{ color: '#FFFFFF', fontSize: 34, lineHeight: 39, fontWeight: '900', letterSpacing: -0.8 }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{nameOf(top.code)}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t(top.country)}</Text>
            </>
          ) : null}
        </Pressable>
      </LaptopTop>
    </View>
  );
}

/** the coloured words under an airport on a flight's card: nothing where there is no board */
export function BoardLink({ code, mine, color }: { code?: string | null; mine?: string | null; color: string }) {
  const router = useRouter();
  if (!hasBoard(code)) return null;
  return (
    <Pressable onPress={() => { lightImpact(); router.push({ pathname: '/airport-board', params: { code: code!.toUpperCase(), ...(mine ? { mine } : {}) } } as never); }} accessibilityRole="button" accessibilityLabel={`${t('Airport board')}, ${code}`} hitSlop={6} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 34, opacity: pressed ? 0.6 : 1 })}>
      <Text numberOfLines={1} style={{ color, fontSize: 15, fontWeight: '800', flexShrink: 1 }}>{t('Airport board')}</Text>
      <Ionicons name="chevron-forward" size={14} color={color} />
    </Pressable>
  );
}

/** on the Flights page: every airport's board behind one picture */
export function BoardsCard() {
  const router = useRouter();
  return (
    <PressableBounce scaleTo={0.98} onPress={() => { lightImpact(); router.push('/airport-board' as never); }} accessibilityRole="button" accessibilityLabel={`${t('Airport boards')}. ${t('See every flight leaving and landing')}`} style={{ height: 132, borderRadius: 26, overflow: 'hidden', justifyContent: 'flex-end', padding: 16, backgroundColor: '#1D3557' }}>
      <ExpoImage source={countryPhoto('NO')} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" transition={200} />
      <SmoothShade stops={[[0, 0], [0.3, 0.05], [0.8, 0.66], [1, 0.72]]} />
      <Text style={{ color: '#FFFFFF', fontSize: 24, lineHeight: 29, fontWeight: '900', letterSpacing: -0.4 }} maxFontSizeMultiplier={1.3}>{t('Airport boards')}</Text>
      <Text style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 20 }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{t('See every flight leaving and landing')}</Text>
    </PressableBounce>
  );
}
