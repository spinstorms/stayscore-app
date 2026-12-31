import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { airportMap } from '../../lib/airportMaps';
import { bestFloor, boxOf, findGates, fitBox, floorSign, floorsOf, lookAt, searchMap, type AirportMap, type Box, type Spot, type SpotKind } from '../../lib/airportMapShape';
import { airportByCode } from '../../lib/airports';
import { floatBox } from '../../lib/floatBox';
import { lightImpact, selectionTick } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { useLaptop } from '../../lib/laptop';
import { useSideInsetStyle } from '../../lib/layout';
import { airportTown } from '../../lib/legSlots';
import { PAGE, PICKED, TAP } from '../../lib/palette';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { Ionicons } from '../../lib/SystemIcon';
import { Text, TextInput } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { ChipRow } from '../FitRow';
import { LaptopTop } from '../LaptopTop';
import { BoxIn, PressableBounce } from '../Motion';
import { AirportMapView, KIND_LOOK, kindName, mapGround, Name, partName, spotName, type Cover, type Trip } from './AirportMapView';

const IOS = Platform.OS === 'ios';
/** the buttons under the map, in this order; one with nothing behind it at this airport is not shown */
const KINDS: { k: SpotKind; n: string }[] = [{ k: 'g', n: 'Gates' }, { k: 'f', n: 'Food' }, { k: 'p', n: 'Shops' }, { k: 'l', n: 'Lounges' }, { k: 'w', n: 'Toilets' }];
const CLOSE = 1.7; // screen points to a metre when we take you to a gate

/** the flag stands on its place, so the place goes a little under the middle */
const atGate = (s: Spot, cover: Cover) => lookAt({ x: s.x, y: s.y - 30 / CLOSE }, CLOSE, cover);
/** how far the keyboard covers the page (0: it is down). On Android the page already ends above the phone's own bar */
function useKeysUp(): number {
  const [keys, setKeys] = useState(0);
  useEffect(() => {
    const a = Keyboard.addListener(IOS ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKeys(e.endCoordinates.height > 160 ? e.endCoordinates.height : 0));
    const b = Keyboard.addListener(IOS ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  return keys;
}

/** our own map of an airport (Oliver, 31 Dec 2026: "starting with Singapore"): stayodds://airport-map?code=SIN&gate=B4 */
export default function AirportMapScreen() {
  const p = useLocalSearchParams<{ code?: string; gate?: string; terminal?: string }>();
  const code = String(p.code ?? '').trim().toUpperCase();
  const { isDark } = useThemeColors();
  const c = isDark ? PAGE.dark : PAGE.light;
  const [got, setGot] = useState<{ code: string; m: AirportMap | 'none' | 'offline' } | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let on = true;
    void airportMap(code).then((m) => { if (on) setGot({ code, m }); });
    return () => { on = false; };
  }, [code, again]);
  const m = got?.code === code ? got.m : null;
  return (
    <>
      <Stack.Screen options={{ title: t('Airport map'), headerTitle: '' }} />
      {m && typeof m === 'object' ? <Page key={`${code} ${p.gate ?? ''} ${p.terminal ?? ''}`} map={m} gate={p.gate} terminal={p.terminal} dark={isDark} /> : (
        <View style={{ flex: 1, backgroundColor: c.page, justifyContent: 'center', padding: 20 }}>
          {m ? (
            <BoxIn style={{ borderRadius: 24, backgroundColor: c.box, padding: 26, alignItems: 'center', gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
              <Text style={{ color: c.ink, fontSize: 18, lineHeight: 25, fontWeight: '700', textAlign: 'center' }}>{m === 'none' ? t('No map of this airport yet') : t('Your phone has no internet just now')}</Text>
              {m === 'offline' ? (
                <PressableBounce onPress={() => { lightImpact(); setGot(null); setAgain((n) => n + 1); }} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 23, paddingHorizontal: 24, justifyContent: 'center', backgroundColor: '#E8501A' }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 16.5, fontWeight: '800' }}>{t('Try again')}</Text>
                </PressableBounce>
              ) : null}
            </BoxIn>
          ) : <ActivityIndicator color={isDark ? TAP.dark : TAP.light} />}
        </View>
      )}
    </>
  );
}

function Page({ map, gate, terminal, dark }: { map: AirportMap; gate?: string; terminal?: string; dark: boolean }) {
  const c = dark ? PAGE.dark : PAGE.light;
  const insets = useSafeAreaInsets(), lap = useLaptop(), keys = useKeysUp();
  const [room, setRoom] = useState({ w: 0, h: 0 });
  // beside each other wherever there is room, and on a phone lying on its side
  const sides = useSideInsetStyle(), pl = sides.paddingLeft, pr = sides.paddingRight, net = room.w - pl - pr; // the Duo's clock column, Android's side menu
  const wide = (net >= 600 || (net >= 480 && net > room.h)) && !lap.on, phone = !wide && !lap.on;
  const [card, setCard] = useState(190);
  const side = Math.min(380, Math.round(net * 0.4)), foot = Math.max(14, insets.bottom);
  // the map's own box: the whole page, the top half of a phone folded like a laptop, or beside the list
  const pw = phone ? room.w : lap.on ? lap.width : net - 42 - side, ph = phone ? room.h : lap.on ? lap.height : room.h - 6 - foot;
  const column = insets.left > 40 || insets.right > 40; // the Duo's column holds the back button itself
  const tabTop = phone ? (IOS ? insets.top + (column ? 14 : 52) : 8) : 12;
  const cover = useMemo<Cover>(() => (phone ? { top: tabTop + (map.tabs.length > 1 ? 48 : 0), bottom: card + Math.max(12, IOS ? insets.bottom : 12), left: pl, right: pr } : { top: map.tabs.length > 1 ? 62 : 6, bottom: 0, left: 0, right: 0 }), [phone, tabTop, insets.bottom, card, map, pl, pr]);

  const floors = useMemo(() => floorsOf(map), [map]);
  const busy = useMemo<Box[]>(() => [...(phone && pl > 40 ? [[0, 0, pl, ph / 2] as Box] : []), ...(phone && pr > 40 ? [[pw - pr, 0, pw, ph / 2] as Box] : []), ...(phone ? [[cover.left, ph - cover.bottom, pw - cover.right, ph] as Box] : []), ...(floors.length > 1 ? [[pw - cover.right - 66, ph - cover.bottom - 146, pw - cover.right, ph - cover.bottom] as Box] : []), ...(map.tabs.length > 1 ? [[0, cover.top - 54, pw, cover.top] as Box] : [])], [floors, map, pw, ph, cover, phone, pl, pr]);

  const found = useMemo(() => findGates(map, gate, terminal), [map, gate, terminal]);
  const mine = found.length === 1 ? found[0] : null;
  const [picked, setPicked] = useState<Spot | null>(mine);
  const kinds = useMemo(() => KINDS.filter(({ k }) => (k === 'g' ? map.gates.length : map.places.some((s) => s.k === k))), [map]);
  const [want, setWant] = useState<SpotKind>(kinds[0]?.k ?? 'g');
  const [floor, setFloor] = useState<number | null>(() => mine?.floors[0] ?? bestFloor(map, ['f', 'p', 'l', 'w'], mine ? [mine.hall] : null));
  const [tab, setTab] = useState<string | null>(null);
  // the same number in several terminals and nobody said which: you choose, we never guess
  const [typed, setTyped] = useState(found.length > 1 ? String(gate) : '');
  const [trip, setTrip] = useState<Trip | null>(null);
  const fly = (to: Trip['to']) => setTrip((o) => ({ n: (o?.n ?? 0) + 1, to }));
  const show = (s: Spot) => {
    setPicked(s);
    setTyped('');
    if (s.floors.length) setFloor((f) => (f != null && s.floors.includes(f) ? f : s.floors[0]));
    fly(atGate(s, cover));
  };
  const pick = useCallback((s: Spot | null) => { setPicked(s); if (s?.floors.length) setFloor((f) => (f != null && s.floors.includes(f) ? f : s.floors[0])); }, []);
  const hallsOf = (name: string | null) => map.tabs.find((q) => q.name === name)?.halls ?? null;
  const openTab = (name: string) => {
    setTab(name);
    const hs = hallsOf(name) ?? [], rings = map.halls.filter((q) => hs.includes(q.hall)).flatMap((q) => q.rings);
    if (!floorsOf(map, [want], hs).includes(floor ?? NaN)) setFloor((f) => bestFloor(map, [want], hs) ?? f);
    if (rings.length) fly(fitBox(boxOf(rings), pw, ph, { top: cover.top + 20, bottom: cover.bottom + 34, left: cover.left + 26, right: cover.right + 26 }));
  };
  const choose = (k: SpotKind) => {
    setWant(k);
    setPicked(null);
    // a floor without any of these would look empty: go to the one with the most
    const hs = hallsOf(tab);
    if (k !== 'g' && !floorsOf(map, [k], hs).includes(floor ?? NaN)) setFloor((f) => bestFloor(map, [k], hs) ?? f);
  };
  const step = (by: number) => { const i = floors.indexOf(floor ?? NaN), to = i < 0 ? (by > 0 ? floors.find((f) => f > (floor ?? -99)) : floors.findLast((f) => f < (floor ?? 99))) : floors[i + by]; if (to != null) { selectionTick(); setFloor(to); setPicked((s) => (s && s.k !== 'g' && s.floors.length && !s.floors.includes(to) ? null : s)); } };
  const hits = useMemo(() => searchMap(map, typed), [map, typed]);
  const lines = useMemo(() => {
    const hs = tab ? map.tabs.find((q) => q.name === tab)?.halls : null;
    const l = (want === 'g' ? map.gates : map.places.filter((s) => s.k === want && s.name)).filter((s) => !hs || hs.includes(s.hall));
    return want === 'g' ? (mine && l.includes(mine) ? [mine, ...l.filter((s) => s !== mine)] : l) : [...l].sort((a, b) => a.name.localeCompare(b.name));
  }, [map, want, tab, mine]);

  const where = (s: Spot) => [s.k === 'g' ? null : s.name ? kindName(s.k) : null, partName(map.names[s.hall] ?? ''), s.k !== 'g' && s.floors.length === 1 && map.signs?.[String(s.floors[0])] ? t('Floor {n}', { n: floorSign(map, s.floors[0]) }) : null].filter(Boolean).join(' · ');
  const town = airportTown(map.code), full = airportByCode(map.code)?.name ?? '';
  const lost = !!gate && !found.length;

  const drawn = pw > 40 && ph > 40 ? (
      <AirportMapView
        // folding the phone or turning it starts the picture again at the same place
        key={`${pw}x${ph}`} map={map} w={pw} h={ph} cover={cover} floor={floor} want={want} picked={picked} mine={mine} dark={dark} onPick={pick} onMoved={() => setTab(null)} busy={busy}
        trip={trip ?? (mine ? { n: 0, to: atGate(mine, cover) } : null)}
      />
    ) : null;
  const tabs = map.tabs.length > 1 ? <ChipRow items={map.tabs.map((q) => ({ k: q.name, name: pw < 560 ? q.name.replace(/^Terminal (?=\w{1,2}$)/, 'T') : partName(q.name), long: partName(q.name) }))} value={tab} onPick={openTab} /> : null;
  const stepper = floors.length > 1 && floor != null ? (
    <View style={{ borderRadius: 25, backgroundColor: c.box, width: 50, alignItems: 'center', boxShadow: '0 2px 10px rgba(0,0,0,0.2)' }}>
      {([1, -1] as const).map((by) => {
        const end = by > 0 ? floor >= floors[floors.length - 1] : floor <= floors[0];
        const b = (
          <Pressable key={by} disabled={end} onPress={() => step(by)} accessibilityRole="button" accessibilityLabel={by > 0 ? t('One floor up') : t('One floor down')} style={({ pressed }) => ({ width: 50, height: 46, alignItems: 'center', justifyContent: 'center', opacity: end ? 0.25 : pressed ? 0.6 : 1 })}>
            <Ionicons name={by > 0 ? 'chevron-up' : 'chevron-down'} size={22} color={dark ? TAP.dark : TAP.light} />
          </Pressable>
        );
        return by > 0 ? (
          <React.Fragment key={by}>
            {b}
            <View accessible accessibilityLabel={t('Floor {n}', { n: floorSign(map, floor) })} style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 11.5, lineHeight: 14, fontWeight: '700', color: c.soft }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1}>{t('Floor')}</Text>
              <Name style={{ fontSize: 21, lineHeight: 25, fontWeight: '900', color: c.ink }}>{floorSign(map, floor)}</Name>
            </View>
          </React.Fragment>
        ) : b;
      })}
    </View>
  ) : null;

  const title = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Name fit scale={1.2} style={{ fontSize: 28, lineHeight: 34, fontWeight: '900', letterSpacing: -0.7, color: c.ink }}>{picked ? spotName(picked) : town === map.code ? map.code : `${town} ${map.code}`}</Name>
        {picked ? <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '600', color: c.soft }} numberOfLines={1} maxFontSizeMultiplier={1.25}>{where(picked) || full}</Text>
          : lost ? <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '600', color: c.soft }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{t('Gate {gate} is not on this map', { gate: String(gate) })}</Text>
            : map.link ? (
              <Pressable onPress={() => { lightImpact(); void Linking.openURL(map.link!).catch(() => undefined); }} accessibilityRole="link" hitSlop={8} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 24, opacity: pressed ? 0.6 : 1 })}>
                <Text style={{ fontSize: 15.5, lineHeight: 21, fontWeight: '700', color: dark ? TAP.dark : TAP.light }} numberOfLines={1} maxFontSizeMultiplier={1.25}>{t("The airport's own map")}</Text>
                <Ionicons name="open-outline" size={15} color={dark ? TAP.dark : TAP.light} />
              </Pressable>
            ) : null}
      </View>
      {mine && picked?.id !== mine.id ? (
        <PressableBounce onPress={() => { lightImpact(); show(mine); }} accessibilityRole="button" accessibilityLabel={`${t('Your gate')} ${mine.name}`} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 15, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: '#E8501A' }}>
          <Ionicons name="locate" size={18} color="#FFFFFF" />
          <Name style={{ fontSize: 17, fontWeight: '900', color: '#FFFFFF' }}>{mine.name}</Name>
        </PressableBounce>
      ) : picked ? (
        <Pressable onPress={() => { selectionTick(); setPicked(null); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? '#3A342F' : '#F1EBDF' }}>
          <Ionicons name="close" size={19} color={c.ink} />
        </Pressable>
      ) : null}
    </View>
  );
  const search = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, borderRadius: 23, paddingHorizontal: 15, backgroundColor: phone ? (dark ? '#3A342F' : '#F1EBDF') : c.box }}>
      <Ionicons name="search" size={18} color={dark ? TAP.dark : TAP.light} />
      <TextInput value={typed} onChangeText={setTyped} placeholder={t('Find a gate or a place')} placeholderTextColor={c.soft} autoCorrect={false} autoCapitalize="none" returnKeyType="done" clearButtonMode="while-editing" onSubmitEditing={() => { if (hits[0]) show(hits[0]); }} style={{ flex: 1, height: 46, paddingVertical: 0, color: c.ink, fontSize: 16.5, fontWeight: '600' }} />
    </View>
  );
  // five buttons of the same width, so all of them are always there
  const chips = kinds.length > 1 ? (
    <View style={{ flexDirection: 'row', gap: 7 }}>
      {kinds.map(({ k, n }) => {
        const on = k === want, ink = on ? '#FFFFFF' : c.ink;
        return (
          <PressableBounce key={k} scaleTo={0.94} wrapStyle={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }} onPress={() => { selectionTick(); choose(k); }} accessibilityRole="button" accessibilityLabel={t(n)} accessibilityState={{ selected: on }}
            style={{ minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 3, backgroundColor: on ? '#E8501A' : phone ? (dark ? '#3A342F' : '#F1EBDF') : c.box }}>
            <Ionicons name={KIND_LOOK[k].icon} size={20} color={ink} />
            <Text style={{ fontSize: 13.5, lineHeight: 17, fontWeight: '800', color: ink }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.15}>{t(n)}</Text>
          </PressableBounce>
        );
      })}
    </View>
  ) : null;
  const row = (s: Spot, first: boolean, last: boolean, own: string = c.box) => {
    const look = KIND_LOOK[s.k].look(dark), on = picked?.id === s.id;
    return (
      <Pressable key={s.id} onPress={() => { selectionTick(); show(s); }} accessibilityRole="button" accessibilityLabel={`${spotName(s)}, ${where(s)}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 13, paddingVertical: 7, opacity: pressed ? 0.7 : 1, backgroundColor: on ? (dark ? PICKED.dark.bg : PICKED.light.bg) : own, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderColor: dark ? '#4A4038' : '#E9E0D2', borderTopLeftRadius: first ? 22 : 0, borderTopRightRadius: first ? 22 : 0, borderBottomLeftRadius: last ? 22 : 0, borderBottomRightRadius: last ? 22 : 0 })}>
        <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: s.k === 'p' ? (dark ? '#3A342F' : '#F1EBDF') : look.bg }}><Ionicons name={KIND_LOOK[s.k].icon} size={18} color={look.ink} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Name scale={1.3} style={{ fontSize: 17.5, lineHeight: 22, fontWeight: '800', color: c.ink }}>{spotName(s)}</Name>
          <Text style={{ fontSize: 14.5, lineHeight: 19, fontWeight: '600', color: c.soft }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{[partName(map.names[s.hall] ?? ''), s.floors.length === 1 && map.signs ? t('Floor {n}', { n: floorSign(map, s.floors[0]) }) : null].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
    );
  };
  const nothing = <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '600', color: c.soft, textAlign: 'center', paddingVertical: 14 }}>{t('Nothing like that on this map')}</Text>;
  const list = (
    <FlatList
      style={{ flex: 1 }} data={typed.trim() ? hits : lines} keyExtractor={(s) => s.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} initialNumToRender={14}
      contentContainerStyle={{ paddingBottom: Math.max(16, insets.bottom + 8) }} extraData={[picked, dark]}
      renderItem={({ item, index }) => row(item, index === 0, index === (typed.trim() ? hits : lines).length - 1)} ListEmptyComponent={nothing}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: phone ? mapGround(dark) : c.page }} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setRoom((o) => (Math.abs(o.w - width) < 1 && Math.abs(o.h - height) < 1 ? o : { w: Math.round(width), h: Math.round(height) })); }}>
      <Stack.Screen options={{ headerTransparent: IOS && phone, headerStyle: { backgroundColor: phone ? (IOS ? 'transparent' : mapGround(dark)) : c.page }, contentStyle: { backgroundColor: phone ? mapGround(dark) : c.page, ...(IOS ? null : { paddingBottom: insets.bottom }) } }} />
      {!room.w ? null : phone ? (
        <>
          {drawn}
          {tabs ? <View pointerEvents="box-none" style={{ position: 'absolute', top: tabTop, left: pl + 12, right: pr + 12 }}>{tabs}</View> : null}
          {stepper ? <View pointerEvents="box-none" style={{ position: 'absolute', right: pr + 12, bottom: cover.bottom + 12 }}>{stepper}</View> : null}
          <View pointerEvents="box-none" style={{ position: 'absolute', left: pl + 10, right: pr + 10, bottom: keys ? keys + 8 : Math.max(12, IOS ? insets.bottom : 12) - 4 }}>
            <BoxIn onLayout={(e) => { const v = Math.round(e.nativeEvent.layout.height); if (!typed && !keys) setCard(v); }} style={{ borderRadius: 28, padding: 15, gap: 12, backgroundColor: c.box, boxShadow: '0 4px 20px rgba(0,0,0,0.22)' }}>
              {typed.trim() ? <View>{hits.length ? hits.slice(0, 4).map((s, i) => row(s, i === 0, i === Math.min(hits.length, 4) - 1)) : nothing}</View> : keys ? null : title}
              {search}
              {keys ? null : chips}
            </BoxIn>
          </View>
        </>
      ) : lap.on ? (
        <View style={[{ flex: 1 }, sides]}>
          <View style={[{ flex: 1, gap: 12, paddingTop: 4 }, lap.body, lap.edges]}>
            {title}
            {search}
            {chips}
            {list}
          </View>
          <LaptopTop lap={lap} bg={mapGround(dark)}>
            <>
              {drawn}
              {tabs ? <View pointerEvents="box-none" style={{ position: 'absolute', top: 12, left: 12, right: 12 }}>{tabs}</View> : null}
              {stepper ? <View style={{ position: 'absolute', right: 12, bottom: 12 }}>{stepper}</View> : null}
            </>
          </LaptopTop>
        </View>
      ) : (
        <View style={{ flex: 1, flexDirection: 'row', gap: 14, paddingLeft: pl + 14, paddingRight: pr + 14, paddingTop: 6 }}>
          <View style={{ width: side, gap: 12 }}>
            <BoxIn style={{ borderRadius: 24, padding: 15, backgroundColor: c.box }}>{title}</BoxIn>
            {search}
            {chips}
            {list}
          </View>
          <View style={{ flex: 1, marginBottom: foot, ...floatBox, backgroundColor: mapGround(dark) }}>
            {drawn}
            {tabs ? <View pointerEvents="box-none" style={{ position: 'absolute', top: 12, left: 12, right: 12 }}>{tabs}</View> : null}
            {stepper ? <View style={{ position: 'absolute', right: 12, bottom: 12 }}>{stepper}</View> : null}
          </View>
        </View>
      )}
    </View>
  );
}
