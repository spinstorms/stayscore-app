import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { AROUND_CATEGORIES, aroundStay, mergeSets, osmSets, wikiSets, type AroundCategory, type AroundSets, type NearPlace } from '../lib/aroundYou';
import { fmtNearKm } from '../lib/units';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { directionsToPlace } from '../lib/directionsSheet';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import type { TripCollection } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { FitRow } from './FitRow';
import type { MapPlace } from './map/types';
import { Image } from './SafeImage';

export type AroundStay = { stay: Hotel; when: 'now' | 'today' | 'tomorrow' | 'near' };

/** Finds the stay the Map tab shows "Around" for (staying now, arriving today or tomorrow, or near a trip hotel). */
export function useAroundStay(trips: TripCollection[], hotels: Hotel[], active = true): AroundStay | null {
  const [v, setV] = useState<AroundStay | null>(null);
  const key = trips.map((tr) => `${tr.id}:${tr.hotelIds.join(',')}`).join('|');
  useEffect(() => {
    if (!active) return;
    let on = true;
    aroundStay(trips, hotels)
      .then((r) => on && setV((prev) => (prev?.stay.id === r?.stay.id && prev?.when === r?.when ? prev : r)))
      .catch(() => undefined);
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hotels.length, active]);
  return v;
}

const catOf = (k: AroundCategory) => AROUND_CATEGORIES.find((c) => c.key === k) ?? AROUND_CATEGORIES[0];

/** The numbered dots the map draws for the list (same numbers, same colours). */
export function mapPlacesFor(list: NearPlace[], max = 20): MapPlace[] {
  return list.slice(0, max).map((p, i) => ({ id: p.id, lat: p.lat, lng: p.lng, label: String(i + 1), name: p.name, about: p.about, color: catOf(p.cat).color, ink: catOf(p.cat).ink }));
}

/**
 * Map tab: "Around [hotel]" once you're staying there (or arriving within a day, or near it). Not on Home: StayOdds
 * isn't a things-to-do app, this is a nice extra on arrival (Oliver 11 Dec). The hotel's photo and logo on top,
 * category chips (Food, Coffee, Sights, Nature, Nightlife, Shopping, Wellness), and a numbered list that matches the
 * dots on the map. A tap opens the in-app directions. Places from Wikipedia and OpenStreetMap: free, no keys.
 */
export function AroundHotelPanel({
  around,
  onPlaces,
  onClose,
  style,
  maxListHeight,
  onLayout,
  here = null,
}: {
  around: AroundStay;
  /** where you are, when you're out away from the hotel (over ~1 km): the panel opens on what's round you instead */
  here?: { lat: number; lng: number } | null;
  /** the places now listed (for the map's dots and to fit the camera), with the hotel */
  onPlaces: (stay: Hotel, list: NearPlace[], kind: string) => void;
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
  /** phones: keep the list short so the map shows above it */
  maxListHeight?: number;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  const { s, pal } = useLook();
  const { stay, when } = around;
  // out on a tour (Oliver 18 Dec 2026 in Tromsø: it only ever showed what was round the hotel): what's round you,
  // with the hotel one tap away
  const [useMe, setUseMe] = useState(Boolean(here));
  useEffect(() => {
    setUseMe(Boolean(here));
  }, [Boolean(here)]);
  const me = useMe && here ? here : null;
  const centre = me ?? { lat: stay.lat, lng: stay.lng };
  const [cat, setCat] = useState<AroundCategory>('top');
  // Wikipedia answers in a second or two, OpenStreetMap can take a while: show what has arrived, add the rest after
  const [wiki, setWiki] = useState<AroundSets | null>(null);
  const [osm, setOsm] = useState<AroundSets | null>(null);
  const [osmDone, setOsmDone] = useState(false);

  useEffect(() => {
    let on = true;
    const here = centre;
    setWiki(null);
    setOsm(null);
    setOsmDone(false);
    wikiSets(here)
      .then((w) => on && setWiki(w))
      .catch(() => on && setWiki({}));
    // each category shows as it lands; after ~25 s whatever hasn't come is left out (no endless "More on the way")
    osmSets(here, (o, done) => {
      if (!on) return;
      setOsm(o);
      if (done) setOsmDone(true);
    })
      .catch(() => undefined)
      .finally(() => on && setOsmDone(true));
    const stop = setTimeout(() => on && setOsmDone(true), 25000);
    return () => {
      on = false;
      clearTimeout(stop);
    };
  }, [stay.id, centre.lat, centre.lng]);

  const osmLoading = !osmDone;
  const sets = useMemo(() => (wiki ? mergeSets(wiki, osm) : null), [wiki, osm]);
  // only categories with places in them; the OpenStreetMap ones join when they arrive (and stay hidden if they can't)
  const cats = AROUND_CATEGORIES.filter((c) => sets?.[c.key]?.length);
  const shownCat: AroundCategory | null = sets ? (sets[cat]?.length ? cat : cats[0]?.key ?? null) : null;
  const list = sets && shownCat ? sets[shownCat] ?? [] : null;
  // the list keeps its height while categories load and switch, so the panel doesn't jump
  const listMin = maxListHeight ? Math.min(maxListHeight, 4 * 66) : 4 * 66;
  const listKey = list ? `${shownCat}:${list.map((p) => p.id).join(',')}` : '';
  useEffect(() => {
    // round you: the map fits you (not the hotel) and the places
    if (list) onPlaces(me ? { ...stay, id: `here:${me.lat.toFixed(3)},${me.lng.toFixed(3)}`, lat: me.lat, lng: me.lng } : stay, list, cat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);

  const hotelPhoto = useMemo(() => resolveHotelPhotoSource(stay.id, stay.thumbnail), [stay.id, stay.thumbnail]);
  const nearPhoto = me ? list?.find((p) => p.photo)?.photo : null;
  const photo = nearPhoto ? { uri: nearPhoto } : hotelPhoto;
  const whenTxt =
    when === 'now' ? t('Staying now') : when === 'today' ? t('Arriving today') : when === 'tomorrow' ? t('Arriving tomorrow') : t('You are nearby');

  return (
    <View style={[s.card, style]} onLayout={onLayout}>
      <View style={s.hero}>
        {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : null}
        <View style={s.shade} />
        {me ? null : <BrandPlate brand={stay.brand} hotelId={stay.id} height={22} maxWidth={104} style={s.logo} />}
        <Pressable
          onPress={() => {
            lightImpact();
            onClose();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('Close')}
          hitSlop={8}
          style={s.close}
        >
          <Ionicons name="close" size={16} color="#FFFFFF" />
        </Pressable>
        <View style={s.heroText}>
          <Text style={s.kicker}>{me ? t('Where you are now') : whenTxt}</Text>
          <Text style={s.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {me ? t('Around you') : t('Around {hotel}', { hotel: stay.name })}
          </Text>
        </View>
      </View>

      {here ? (
        <View style={s.switchRow}>
          {[
            { on: Boolean(me), icon: 'locate' as const, label: t('Around you'), pick: true },
            { on: !me, icon: 'bed' as const, label: stay.name, pick: false },
          ].map((o) => (
            <Pressable
              key={String(o.pick)}
              onPress={() => {
                lightImpact();
                setUseMe(o.pick);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: o.on }}
              style={[s.switchBtn, o.on && s.switchOn]}
            >
              <Ionicons name={o.icon} size={14} color={o.on ? '#FFFFFF' : pal.ink} />
              <Text style={[s.switchTxt, o.on && { color: '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {o.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <FitRow
        style={s.chips}
        gap={7}
        value={shownCat}
        onPick={(k) => { lightImpact(); setCat(k); }}
        items={cats.map((c) => {
          const on = c.key === shownCat;
          return {
            k: c.key,
            name: t(c.label),
            el: (
              <Pressable
                onPress={() => {
                  lightImpact();
                  setCat(c.key);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[s.chip, on && s.chipOn]}
              >
                <View style={[s.chipDot, !on && { backgroundColor: c.color }]}>
                  <Ionicons name={c.icon as keyof typeof Ionicons.glyphMap} size={14} color={on ? '#FFFFFF' : c.ink} />
                </View>
                <Text style={[s.chipTxt, on && { color: '#FFFFFF' }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>{t(c.label)}</Text>
              </Pressable>
            ),
          };
        })}
        more={(label, on, open) => (
          <Pressable onPress={open} accessibilityRole="button" style={[s.chip, on && s.chipOn]}>
            <Text style={[s.chipTxt, on && { color: '#FFFFFF' }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>{label}</Text>
            <Ionicons name="chevron-down" size={14} color={on ? '#FFFFFF' : pal.ink} />
          </Pressable>
        )}
      />

      {list === null || (!list.length && osmLoading) ? (
        <View style={[s.empty, { minHeight: listMin }]}>
          <ActivityIndicator color={pal.tap} />
          <Text style={s.emptyTxt}>{me ? t('Finding places near you…') : t('Finding places near the hotel…')}</Text>
        </View>
      ) : list.length === 0 ? (
        <View style={[s.empty, { minHeight: listMin }]}>
          <Ionicons name="compass-outline" size={22} color={pal.soft} />
          <Text style={s.emptyTxt}>{me ? t('Nothing listed near you yet.') : t('Nothing listed near the hotel yet.')}</Text>
        </View>
      ) : (
        <ScrollView style={maxListHeight ? { maxHeight: maxListHeight, minHeight: listMin } : { flexShrink: 1, flexGrow: 0, minHeight: listMin }} contentContainerStyle={{ paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
          {list.slice(0, 20).map((p, i) => {
            const c = catOf(p.cat);
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  lightImpact();
                  directionsToPlace({ lat: p.lat, lng: p.lng, name: p.name, photo: p.photo, about: p.about });
                }}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}, ${fmtNearKm(p.km)}. ${t('Directions')}`}
                style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
              >
                <View style={[s.tile, { backgroundColor: c.color }]}>
                  {p.photo ? (
                    <Image source={{ uri: p.photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={120} />
                  ) : (
                    <Ionicons name={c.icon as keyof typeof Ionicons.glyphMap} size={22} color={c.ink} />
                  )}
                  <View style={[s.num, { backgroundColor: c.color }]}>
                    <Text style={[s.numTxt, { color: c.ink }]}>{i + 1}</Text>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.name} numberOfLines={2}>
                    {p.name}
                  </Text>
                  <Text style={s.about} numberOfLines={2}>
                    {[me ? t('{d} away', { d: fmtNearKm(p.km) }) : t('{d} from the hotel', { d: fmtNearKm(p.km) }), p.about].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Ionicons name="navigate-circle" size={28} color={pal.tap} />
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <Text style={s.credit}>Wikipedia · © OpenStreetMap contributors</Text>
    </View>
  );
}

/** The folded state: a glass pill with the hotel's logo, to open the panel again. */
export function AroundHotelPill({ around, onPress, style, here = null }: { around: AroundStay; onPress: () => void; style?: StyleProp<ViewStyle>; here?: { lat: number; lng: number } | null }) {
  const { s, pal } = useLook();
  const label = here ? t('Around you') : t('Around {hotel}', { hotel: around.stay.name });
  return (
    <Pressable
      onPress={() => {
        lightImpact();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[s.pill, style]}
    >
      <Ionicons name={here ? 'locate' : 'compass'} size={16} color={pal.tap} />
      {here ? null : <BrandPlate brand={around.stay.brand} hotelId={around.stay.id} height={16} maxWidth={70} />}
      <Text style={s.pillTxt} numberOfLines={1}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={14} color={pal.soft} />
    </Pressable>
  );
}

// white by day like the search bar beside it, warm dark by night (Oliver, 28 Dec 2026: "we're in light mode, so why is that a
// dark box?")
const DAY = { box: '#FFFFFF', edge: 'rgba(15,43,51,0.10)', ink: '#0F2B33', soft: '#4A443C', chip: '#FFFFFF', chipEdge: '#E0CDB8', tap: '#C2410C' };
const NIGHT: typeof DAY = { box: '#26211D', edge: 'rgba(255,255,255,0.15)', ink: '#F5F2EC', soft: '#CFC7BC', chip: '#322B26', chipEdge: '#4A4038', tap: '#FF8B5E' };
const styles = (c: typeof DAY) => StyleSheet.create({
  card: {
    // no line round it: the photo reaches the edge (Oliver, 29 Dec 2026)
    backgroundColor: c.box,
    borderRadius: 26,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  hero: { height: 104, justifyContent: 'flex-end', backgroundColor: '#2A221D' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8,10,12,0.38)' },
  logo: { position: 'absolute', top: 10, left: 12 },
  close: { position: 'absolute', top: 9, right: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  heroText: { paddingHorizontal: 14, paddingBottom: 10 },
  kicker: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  title: { color: '#FFFFFF', fontSize: 21, fontWeight: '900', marginTop: 1, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  switchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 11 },
  switchBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 36, borderRadius: 18, paddingHorizontal: 10, borderWidth: 1, borderColor: c.chipEdge },
  switchOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  switchTxt: { color: c.ink, fontSize: 14.5, fontWeight: '900', flexShrink: 1 },
  chips: { marginHorizontal: 12, marginVertical: 11 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, borderWidth: 1, justifyContent: 'center', borderColor: c.chipEdge, backgroundColor: c.chip },
  chipDot: { width: 24, height: 24, borderRadius: 12, marginLeft: -5, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  chipTxt: { color: c.ink, fontSize: 14.5, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 12, paddingVertical: 7 },
  tile: { width: 52, height: 52, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  num: { position: 'absolute', left: 3, top: 3, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFFFFF' },
  numTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' },
  name: { color: c.ink, fontSize: 16, fontWeight: '800' },
  about: { color: c.soft, fontSize: 14, lineHeight: 18, fontWeight: '600', marginTop: 2 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 22, paddingHorizontal: 18 },
  emptyTxt: { color: c.soft, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  credit: { color: c.soft, fontSize: 12, fontWeight: '700', paddingHorizontal: 14, paddingTop: 6, paddingBottom: 12 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: c.box,
    borderWidth: 1,
    borderColor: c.edge,
    maxWidth: 340,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  pillTxt: { color: c.ink, fontSize: 15, fontWeight: '800', flexShrink: 1 },
});
const LOOKS = { day: styles(DAY), night: styles(NIGHT) };
const useLook = () => { const { isDark } = useThemeColors(); return isDark ? { s: LOOKS.night, pal: NIGHT } : { s: LOOKS.day, pal: DAY }; };
