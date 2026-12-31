import { useLaptop } from '../lib/laptop';
import { LaptopPlace, LaptopTop } from './LaptopTop';
import { regionalPhotoForHotel, regionalPhotoForKey } from '../lib/regionalPhotos';
import { Ionicons } from '../lib/SystemIcon';
import { atLeastVersion } from '../lib/nativeVersion';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ChipRow } from './FitRow';
import { usePageInsets } from '../lib/layout';
import { BrandPlate } from './BrandPlate';
import CompareMap from './CompareMap';
import { Image } from './SafeImage';
import { ORANGE } from './SettingsList';
import { calendarDaysUntil } from '../lib/countdown';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useOnDeviceAI } from '../lib/onDeviceAI';
import { useStayOdds } from '../lib/store';
import { Text, TextInput } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import {
  ACCENTS,
  BLOCKS,
  deleteRecipe,
  defaultBlocks,
  fitBlocks,
  hotelsAsCards,
  isHotelsBlock,
  loadRecipes,
  lookAsked,
  makerSuggestions,
  newRecipeId,
  recipeFromText,
  saveRecipe,
  watchFace,
  wearFace,
  type MakerContext,
  type WidgetBlock,
  type WidgetCustom,
  type WidgetRecipe,
  type WidgetSubject,
} from '../lib/widgetMaker';
import { previewCustomWidget, widgetPhotoUrl } from '../lib/widgetSync';

/** N152: My Widget is in the app from 1.4.4 (iPhone, iPad and Android) */
export function widgetMakerAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  return atLeastVersion(1, 4, 4);
}

type Size = 'small' | 'medium' | 'large' | 'watch';
/** the Home Screen widgets draw hotel cards and the Colour look from 1.4.6; older builds keep the list and the dark look */
const CARDS_READY = atLeastVersion(1, 4, 6);
/** 1.4.7 widgets draw the hotels as rows with bigger square photos (the 'list' style) */
const SMALL_PHOTOS_READY = atLeastVersion(1, 4, 7);
/** 1.6.6 widgets draw the map look (the hotels on a satellite map) */
export const MAP_READY = atLeastVersion(1, 6, 6);
const IOS = Platform.OS === 'ios';
/** N337: the Apple Watch draws the widgets you make too */
export const WATCH_READY = IOS && !(Platform as { isPad?: boolean }).isPad && atLeastVersion(1, 8, 13);
/** the Android watch draws them as a tile and on the watch face from 1.8.15. Kept apart from WATCH_READY, whose words say Apple Watch.
 *  Not on big tablets, which cannot be paired with a watch (an open folding phone is narrower than they are) */
export const WEAR_READY = Platform.OS === 'android' && atLeastVersion(1, 8, 15) && Math.min(Dimensions.get('screen').width, Dimensions.get('screen').height) < 780;
const ANY_WATCH = WATCH_READY || WEAR_READY;
/** the watch app that comes with 1.8.18 shows the trip's hotels under the big one too */
const HOTELS_UNDER = atLeastVersion(1, 8, 18);
const SF_TO_ION: Record<string, keyof typeof Ionicons.glyphMap> = {
  'airplane.departure': 'airplane',
  'car.fill': 'car',
  'star.fill': 'star',
  'tag.fill': 'pricetag',
  'bag.fill': 'bag-check',
  'key.fill': 'key',
  'sun.horizon.fill': 'sunny',
  'sun.max.fill': 'sunny',
  'cloud.sun.fill': 'partly-sunny',
  'cloud.fill': 'cloud',
  'cloud.fog.fill': 'cloud',
  'cloud.drizzle.fill': 'rainy',
  'cloud.rain.fill': 'rainy',
  'cloud.heavyrain.fill': 'rainy',
  'cloud.snow.fill': 'snow',
  'cloud.bolt.rain.fill': 'thunderstorm',
  suitcase: 'briefcase',
  airplane: 'airplane',
  'arrow.left.arrow.right': 'swap-horizontal',
  sparkles: 'sparkles',
};
const ACCENT_DEEP: Record<string, string> = { coral: '#1D1916', navy: '#0D1A3D', gold: '#382908', sea: '#052E38', forest: '#0D2E1A', plum: '#2E123D' };
/** the Colour look: a bright wash of the accent into its deep shade (StayOddsWidgets.swift CustomLook.bright) */
const ACCENT_BRIGHT: Record<string, string> = { coral: '#E8501A', navy: '#2F5FD0', gold: '#D9941A', sea: '#13A3A8', forest: '#2E9E4A', plum: '#9B3FC9' };

/** a hotel as a big photo card: its picture, name and score (the 1.4.6 widgets draw the same) */
function HotelCard({ r, hotelsById, accent, unit, nameSize = 13 }: { r: NonNullable<WidgetCustom['rows']>[number]; hotelsById: Map<string, Hotel>; accent: string; unit: number; nameSize?: number }) {
  const h = r.hotelId ? hotelsById.get(r.hotelId) : undefined;
  const uri = h ? widgetPhotoUrl(h) : null;
  return (
    <View style={{ flex: 1, minWidth: 0, borderRadius: 14 * unit, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.15)' }}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0) 35%, rgba(0,0,0,0.85) 100%)' } as never]} />
      {r.value ? (
        <View style={{ position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
          <Text style={{ color: accent, fontSize: 12, fontWeight: '900' }}>{r.value}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: 8 }}>
        {h && r.logoKey ? <BrandPlate brand={h.brand} hotelId={h.id} height={11} maxWidth={70} /> : null}
        <Text numberOfLines={2} style={[{ color: '#fff', fontSize: nameSize * unit, fontWeight: '900' }, styles.textShadow]}>{r.title}</Text>
      </View>
    </View>
  );
}

/** 1.4.7 small photos: a hotel as a row with a square picture, logo and score, as targets/widgets CustomPhotoRow draws it */
function PhotoRow({ r, hotelsById, accent, unit, ink, thumb, nameSize = 13, scoreRight = false, detail = true }: { r: NonNullable<WidgetCustom['rows']>[number]; hotelsById: Map<string, Hotel>; accent: string; unit: number; ink: string; thumb: number; nameSize?: number; scoreRight?: boolean; detail?: boolean }) {
  const h = r.hotelId ? hotelsById.get(r.hotelId) : undefined;
  const uri = h ? widgetPhotoUrl(h) : null;
  const t = thumb * unit;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: (thumb >= 70 ? 12 : 8) * unit }}>
      <View style={{ width: t, height: t, borderRadius: t * 0.18, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.15)' }}>
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {h && r.logoKey ? <BrandPlate brand={h.brand} hotelId={h.id} height={thumb >= 70 ? 13 : 11} maxWidth={70} /> : null}
          {!scoreRight && r.value ? <Text style={{ color: accent, fontSize: nameSize * unit, fontWeight: '900' }}>{r.value}</Text> : null}
        </View>
        <Text numberOfLines={thumb >= 46 ? 2 : 1} style={[{ color: ink, fontSize: nameSize * unit, fontWeight: '800', lineHeight: nameSize * unit * 1.15 }, styles.textShadow]}>{r.title}</Text>
        {detail && thumb >= 70 && r.detail ? <Text numberOfLines={1} style={[styles.tileDetail, { color: 'rgba(255,255,255,0.8)' }]}>{r.detail}</Text> : null}
      </View>
      {scoreRight && r.value ? <Text style={{ color: accent, fontSize: (thumb >= 70 ? 20 : 16) * unit, fontWeight: '900' }}>{r.value}</Text> : null}
    </View>
  );
}

function accentColour(w: WidgetCustom): string {
  if (w.look === 'light') return ORANGE;
  return ACCENTS.find((a) => a.id === w.accent)?.colour ?? '#FF8C5A';
}

function heroValue(tile: { value: string; countdownMs?: number }): string {
  if (!tile.countdownMs) return tile.value;
  const ms = tile.countdownMs - Date.now();
  if (ms <= 0) return tile.value;
  if (ms > 36 * 3600000) return `${calendarDaysUntil(tile.countdownMs)} days`;
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h} hr ${m} min`;
}

const WATCH_GROUND = { dark: '#141210', cream: '#F7F0E3', sun: '#F9C74F', ours: '#E8501A', teal: '#0B6E73' };
/** the made widget in the wide slot of a watch face (targets/watch-widgets MyWatchView), a little larger than life */
function WatchPreview({ w, hotelsById, width }: { w: WidgetCustom; hotelsById: Map<string, Hotel>; width: number }) {
  const f = watchFace(w, undefined, HOTELS_UNDER);
  const W = Math.min(width, 330);
  const u = W / 184;
  const h = w.photoHotelId ? hotelsById.get(w.photoHotelId) : undefined;
  const uri = h ? widgetPhotoUrl(h) : null;
  const place = uri ? undefined : regionalPhotoForKey(w.regionKey);
  const pale = f.ground === 'cream' || f.ground === 'sun';
  const ink = pale ? '#0F2B33' : '#FFFFFF';
  return (
    <View style={{ width: W, height: 81.5 * u, borderRadius: 16 * u, overflow: 'hidden', backgroundColor: f.ground === 'photo' ? WATCH_GROUND.dark : WATCH_GROUND[f.ground], paddingHorizontal: 10 * u, justifyContent: 'center' }}>
      {f.ground === 'photo' && (uri || place) ? <Image source={uri ? { uri } : place} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      {f.ground === 'photo' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]} /> : null}
      {f.score ? (
        <View style={{ alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 99, paddingHorizontal: 6 * u }}>
          <Text maxFontSizeMultiplier={1} style={{ color: '#E8501A', fontSize: 23 * u, lineHeight: 28 * u, fontWeight: '900' }}>{f.big}</Text>
        </View>
      ) : (
        <Text maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={{ color: ink, fontSize: 28 * u, lineHeight: 34 * u, fontWeight: '900', letterSpacing: -0.5 }}>{f.big}</Text>
      )}
      {f.lines.map((x, i) => (
        <Text key={x} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: i === 1 && !pale && f.ground !== 'ours' ? '#FFD9A8' : ink, fontSize: 13 * u, lineHeight: 16 * u, fontWeight: '700' }}>{x}</Text>
      ))}
    </View>
  );
}

const WEAR_COLOUR = { score: '#FF8C5A', sun: '#F9C74F', teal: '#45C4C9' };
/** the made widget as the round tile of an Android watch (targets/wear MyWidget.kt) */
function WearPreview({ w, hotelsById, width }: { w: WidgetCustom; hotelsById: Map<string, Hotel>; width: number }) {
  const f = wearFace(w, undefined, HOTELS_UNDER);
  const W = Math.min(width, 250);
  const u = W / 227;
  const h = f.photo && w.photoHotelId ? hotelsById.get(w.photoHotelId) : undefined;
  const uri = h ? widgetPhotoUrl(h) : null;
  const place = uri || !f.photo ? undefined : regionalPhotoForKey(w.regionKey);
  const tint = f.colour ? WEAR_COLOUR[f.colour] : null;
  const alone = !f.top && !f.lines.length;
  const icon = w.hero?.symbol ? SF_TO_ION[w.hero.symbol] : undefined;
  const line = (x: string, size: number, color: string, weight: '700' | '900' = '700', rows: 1 | 2 = 1) => (
    <Text key={x} maxFontSizeMultiplier={1} numberOfLines={rows} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color, fontSize: size * u, lineHeight: size * 1.2 * u, fontWeight: weight, textAlign: 'center' }}>{x}</Text>
  );
  return (
    <View style={{ width: W, height: W, borderRadius: W / 2, overflow: 'hidden', backgroundColor: '#000000', borderWidth: tint ? 6 * u : 0, borderColor: tint ?? '#000000', paddingHorizontal: (tint ? 24 : 30) * u, justifyContent: 'center' }}>
      {uri || place ? (
        <View style={{ alignSelf: 'center', width: (alone ? 160 : 128) * u, height: (alone ? 100 : 48) * u, borderRadius: 14 * u, overflow: 'hidden', marginBottom: 6 * u }}>
          <Image source={uri ? { uri } : place} style={StyleSheet.absoluteFill} contentFit="cover" />
        </View>
      ) : icon ? <Ionicons name={icon} size={20 * u} color={tint ?? '#FF8C5A'} style={{ alignSelf: 'center', marginBottom: 4 * u }} /> : null}
      {f.top ? line(f.top, 13, '#FF8C5A') : null}
      {line(f.big, alone ? 24 : 36, tint ?? '#FFFFFF', '900', alone ? 2 : 1)}
      {f.lines.map((x, i) => line(x, 14, i === 0 ? '#FFFFFF' : '#FFD9A8'))}
    </View>
  );
}

/** ready to start from, on the first page: the watch could only be found after starting a widget (Oliver, 31 Dec 2026: "Where is the
 *  widget making on the watch?") */
const WATCH_STARTS: { key: string; name: string; blocks: WidgetBlock[]; look: WidgetRecipe['look'] }[] = [
  { key: 'countdown', name: 'Countdown', blocks: ['countdown', 'flight', 'weather'], look: 'photo' },
  { key: 'flight', name: 'Next flight', blocks: ['flight', 'countdown', 'weather'], look: 'colour' },
  { key: 'weather', name: 'Weather', blocks: ['weather', 'countdown', 'flight'], look: 'colour' },
  { key: 'photo', name: 'Just the photo', blocks: [], look: 'photo' },
];

const startOf = (x: (typeof WATCH_STARTS)[number], name: string): WidgetRecipe => ({ id: newRecipeId(), name, subject: { kind: 'trip' }, blocks: x.blocks, look: x.look, accent: 'coral', created: Date.now() });

/** The made widget drawn the way the Home Screen will draw it (targets/widgets/StayOddsWidgets.swift MyWidgetView). */
function WidgetPreview({ w, size, hotelsById, width }: { w: WidgetCustom; size: Size; hotelsById: Map<string, Hotel>; width: number }) {
  const light = w.look === 'light';
  const photo = (w.look ?? 'photo') === 'photo';
  const colour = w.look === 'colour';
  const rows = w.rows ?? [];
  const cards = CARDS_READY && w.rowStyle === 'cards' && rows.length > 0;
  const photoRows = !cards && SMALL_PHOTOS_READY && rows.length > 0;
  const ink = light ? '#000' : '#fff';
  const accent = accentColour(w);
  const hero = w.hero ?? w.tiles[0];
  const tiles = w.hero ? w.tiles : w.tiles.slice(1);
  const ph = w.photoHotelId ? hotelsById.get(w.photoHotelId) : undefined;
  const uri = ph ? widgetPhotoUrl(ph) : null;
  // no hotel behind it (its card already shows that photo): the place's own photo, as the widget draws it
  const regionPic = !uri && rows[0]?.hotelId ? regionalPhotoForHotel(rows[0].hotelId) : !uri ? regionalPhotoForKey(w.regionKey) : undefined;
  const unit = width / 360;
  const box = size === 'small' ? { width: 170 * unit, height: 170 * unit } : size === 'medium' ? { width: 360 * unit, height: 170 * unit } : { width: 360 * unit, height: 378 * unit };
  const shadow = light ? null : styles.textShadow;
  const logoHotel = w.logoKey && ph ? ph : undefined;

  const tileView = (tl: NonNullable<typeof hero>, i: number, big = 17) => (
    <View key={i} style={{ flex: 1, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {tl.symbol ? <Ionicons name={SF_TO_ION[tl.symbol] ?? 'ellipse'} size={11} color={accent} /> : null}
        <Text numberOfLines={1} style={[styles.tileLabel, { color: light ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.78)' }]}>{tl.label.toUpperCase()}</Text>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tileValue, { color: ink, fontSize: big * unit }, shadow]}>{heroValue(tl)}</Text>
      {tl.detail ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.tileDetail, { color: light ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.82)' }]}>{tl.detail}</Text> : null}
    </View>
  );

  const heroView = (fs: number) =>
    hero ? (
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {hero.symbol ? <Ionicons name={SF_TO_ION[hero.symbol] ?? 'ellipse'} size={12} color={accent} /> : null}
          <Text numberOfLines={1} style={[styles.tileLabel, { color: light ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.8)', fontSize: 11 }]}>{hero.label.toUpperCase()}</Text>
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.heroValue, { color: ink, fontSize: fs * unit }, shadow]}>{heroValue(hero)}</Text>
        {hero.detail ? <Text numberOfLines={1} style={[styles.tileDetail, { color: light ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.85)', fontSize: 12 }]}>{hero.detail}</Text> : null}
      </View>
    ) : null;

  // 1.6.6 the map look: the map with the hotels' logos on it, the blocks in a dark panel underneath, as the widgets draw it
  if (w.look === 'map' && w.pins?.length) {
    const pins = w.pins.map((p) => ({ id: p.id, name: p.name, brand: hotelsById.get(p.id)?.brand ?? null, pct: p.score ?? null, lat: p.lat, lng: p.lng, color: ORANGE }));
    const line = [hero, ...tiles].filter(Boolean) as NonNullable<typeof hero>[];
    return (
      <View style={[styles.widget, box, { backgroundColor: '#1D1916' }]}>
        <View style={{ flex: 1, overflow: 'hidden' }} pointerEvents="none">
          <View style={size === 'large' ? { flex: 1 } : { width: '170%', height: '170%', transform: [{ scale: 1 / 1.7 }], transformOrigin: 'top left' }}>
            <CompareMap key={`${size}|${pins.map((p) => p.id).join('|')}`} hotels={pins} places={[]} lines={[]} fit={pins} isDark still tiny={size !== 'large'} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 14 * unit, paddingVertical: 9 * unit, gap: 5 }}>
          <Text numberOfLines={size === 'small' ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.title, { color: '#fff', fontSize: size === 'small' ? 13 : 15 }]}>{w.title}</Text>
          {size === 'small'
            ? line[0] ? <Text numberOfLines={1} style={[styles.smallLine, { color: accent }]}>{line[0].label} {heroValue(line[0])}</Text> : null
            : line.length ? <View style={{ flexDirection: 'row', gap: 10 }}>{line.slice(0, 3).map((tl, i) => tileView(tl, i, 16))}</View> : null}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.widget, box, { backgroundColor: light ? '#F7F0E3' : colour ? ACCENT_BRIGHT[w.accent ?? 'coral'] ?? ORANGE : ACCENT_DEEP[w.accent ?? 'coral'] ?? '#1D1916' }, light && ({ borderWidth: 1, borderColor: 'rgba(15,43,51,0.14)', boxShadow: '0px 6px 18px rgba(15,43,51,0.18)' } as never)]}>
      {photo && (uri || regionPic) ? <Image source={uri ? { uri } : regionPic} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      {photo ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.12) 42%, rgba(0,0,0,0.9) 100%)' } as never]} />
      ) : colour ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(135deg, ${ACCENT_BRIGHT[w.accent ?? 'coral'] ?? ORANGE} 0%, ${ACCENT_DEEP[w.accent ?? 'coral'] ?? '#1D1916'} 100%)` } as never]} />
      ) : !light ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(135deg, ${ACCENT_DEEP[w.accent ?? 'coral'] ?? '#1D1916'} 0%, #000 100%)` } as never]} />
      ) : null}
      <View style={{ flex: 1, padding: 14 * unit, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <View style={{ flex: 1, gap: 3 }}>
            {logoHotel ? <BrandPlate brand={logoHotel.brand} hotelId={logoHotel.id} height={15} maxWidth={90} bare={!photo} /> : null}
            <Text numberOfLines={2} style={[styles.title, { color: ink }, shadow]}>{w.title}</Text>
          </View>
          {size !== 'small' && !(photoRows && size === 'medium') && w.subtitle ? (
            <Text numberOfLines={2} style={[styles.subtitle, { color: light ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.85)' }, shadow]}>{w.subtitle}</Text>
          ) : null}
        </View>
        {cards ? (
          <View style={{ flex: 1, gap: 6 * unit }}>
            {hero && size !== 'small' ? (
              <Text numberOfLines={1} style={[styles.smallLine, { color: light ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.92)' }, shadow]}>
                {hero.label} {heroValue(hero)}
                {tiles[0] ? `  ·  ${tiles[0].label} ${tiles[0].value}` : ''}
              </Text>
            ) : null}
            {size === 'large' && rows.length > 2 ? (
              <>
                <View style={{ flex: 1, flexDirection: 'row', gap: 8 * unit }}>
                  {rows.slice(0, 2).map((r, i) => <HotelCard key={i} r={r} hotelsById={hotelsById} accent={accent} unit={unit} nameSize={15} />)}
                </View>
                <View style={{ flex: 1, flexDirection: 'row', gap: 8 * unit }}>
                  {rows.slice(2, 4).map((r, i) => <HotelCard key={i} r={r} hotelsById={hotelsById} accent={accent} unit={unit} nameSize={15} />)}
                </View>
              </>
            ) : (
              <View style={{ flex: 1, flexDirection: size === 'small' ? 'column' : 'row', gap: 8 * unit }}>
                {rows.slice(0, size === 'small' ? 2 : 3).map((r, i) => <HotelCard key={i} r={r} hotelsById={hotelsById} accent={accent} unit={unit} nameSize={size === 'large' ? 17 : 13} />)}
              </View>
            )}
          </View>
        ) : null}
        {photoRows && size === 'small' ? (
          <View style={{ flex: 1, gap: (hero ? 7 : 5) * unit }}>
            {rows.slice(0, hero ? 2 : 3).map((r, i) => <PhotoRow key={i} r={r} hotelsById={hotelsById} accent={accent} unit={unit} ink={ink} thumb={hero ? 40 : 32} nameSize={12} detail={false} />)}
            <View style={{ flex: 1 }} />
            {hero ? (
              <Text numberOfLines={1} style={[styles.smallLine, { color: light ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.92)' }, shadow]}>
                {hero.label} {heroValue(hero)}
                {tiles[0] ? `  ·  ${tiles[0].label} ${tiles[0].value}` : ''}
              </Text>
            ) : null}
          </View>
        ) : photoRows && size === 'medium' ? (
          <View style={{ flex: 1, flexDirection: 'row', gap: 12 * unit, marginTop: hero ? -4 : 0 }}>
            {hero ? (
              <View style={{ width: 98 * unit, justifyContent: 'flex-end' }}>
                {heroView(30)}
                {tiles[0] ? <Text numberOfLines={1} style={[styles.smallLine, { color: light ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.92)' }, shadow]}>{tiles[0].value}</Text> : null}
              </View>
            ) : null}
            {hero ? <View style={{ width: 1, backgroundColor: light ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.18)', marginVertical: 4 }} /> : null}
            <View style={{ flex: 1, justifyContent: 'center', gap: 10 * unit }}>
              {rows.slice(0, 2).map((r, i) => <PhotoRow key={i} r={r} hotelsById={hotelsById} accent={accent} unit={unit} ink={ink} thumb={hero ? 46 : 52} scoreRight />)}
            </View>
          </View>
        ) : photoRows ? (
          (() => {
            const top = [hero, ...tiles].filter(Boolean).slice(0, 3) as NonNullable<typeof hero>[];
            const shown = rows.slice(0, top.length ? 3 : 4);
            const thumb = shown.length <= 2 ? 84 : shown.length === 3 ? 62 : 52;
            return (
              <View style={{ flex: 1, gap: 8 * unit }}>
                {top.length ? (
                  <View style={{ flexDirection: 'row', gap: 8 * unit }}>
                    {top.map((tl, i) => (
                      <View key={i} style={{ flex: 1, minWidth: 0, flexDirection: 'row', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: light ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.14)' }}>{tileView(tl, i, 18)}</View>
                    ))}
                  </View>
                ) : null}
                <View style={{ flex: 1, justifyContent: 'space-evenly' }}>
                  {shown.map((r, i) => <PhotoRow key={i} r={r} hotelsById={hotelsById} accent={accent} unit={unit} ink={ink} thumb={thumb} nameSize={thumb >= 70 ? 16 : 14} scoreRight />)}
                </View>
              </View>
            );
          })()
        ) : null}
        {!cards && !photoRows ? <View style={{ flex: 1 }} /> : null}
        {cards || photoRows ? null : !hero && rows.length && size !== 'large' ? (
          <View style={{ gap: 6 }}>
            {rows.slice(0, size === 'small' ? 3 : 2).map((r, i) => {
              const h = r.hotelId ? hotelsById.get(r.hotelId) : undefined;
              const ru = h ? widgetPhotoUrl(h) : null;
              return (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {size !== 'small' ? <View style={styles.rowThumb}>{ru ? <Image source={{ uri: ru }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View> : null}
                  <Text numberOfLines={1} style={[styles.rowTitle, { color: ink, flex: 1 }, shadow]}>{r.title}</Text>
                  <Text style={[styles.rowValue, { color: accent, fontSize: 13 }]}>{r.value}</Text>
                </View>
              );
            })}
          </View>
        ) : size === 'small' ? (
          <>
            {heroView(30)}
            {tiles[0] ? (
              <Text numberOfLines={1} style={[styles.smallLine, { color: light ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.92)' }, shadow]}>
                {tiles[0].label} {tiles[0].value}
              </Text>
            ) : null}
          </>
        ) : size === 'medium' ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <View style={{ flex: 1.3, minWidth: 0 }}>{heroView(32)}</View>
            {tiles.slice(0, 2).map((tl, i) => tileView(tl, i))}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {heroView(40)}
            {tiles.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 }}>
                {tiles.slice(0, 4).map((tl, i) => (
                  <View key={i} style={{ width: '50%', paddingRight: 8, flexDirection: 'row' }}>
                    {tileView(tl, i, 18)}
                  </View>
                ))}
              </View>
            ) : null}
            {(w.rows ?? []).slice(0, tiles.length > 2 ? 2 : 3).map((r, i) => {
              const h = r.hotelId ? hotelsById.get(r.hotelId) : undefined;
              const ru = h ? widgetPhotoUrl(h) : null;
              return (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={styles.rowThumb}>{ru ? <Image source={{ uri: ru }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.rowTitle, { color: ink }]}>{r.title}</Text>
                    {r.detail ? <Text numberOfLines={1} style={[styles.tileDetail, { color: light ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.8)' }]}>{r.detail}</Text> : null}
                  </View>
                  <Text style={[styles.rowValue, { color: accent }]}>{r.value}</Text>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

function Chip({ label, on, onPress, icon, dark, number }: { label: string; on: boolean; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap; dark: boolean; number?: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, { backgroundColor: on ? ORANGE : dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)', borderColor: on ? ORANGE : dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)' }]}
    >
      {number ? (
        <View style={styles.chipNumber}>
          <Text style={styles.chipNumberText}>{number}</Text>
        </View>
      ) : icon ? (
        <Ionicons name={icon} size={15} color={on ? '#fff' : dark ? '#fff' : '#1D1916'} />
      ) : null}
      <Text style={[styles.chipText, { color: on ? '#fff' : dark ? '#fff' : '#1D1916' }]}>{label}</Text>
    </Pressable>
  );
}

export default function WidgetMakerScreen() {
  const { isDark } = useThemeColors();
  const insets = usePageInsets();
  const { width: winW } = useWindowDimensions();
  const ai = useOnDeviceAI();
  const { hotels, shortlist, tripCollections } = useStayOdds();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const bg = isDark ? '#14110F' : '#F7F0E3';
  const card = isDark ? '#1F1B18' : '#FFFFFF';
  const label = isDark ? '#FFFFFF' : '#1D1916';
  const secondary = isDark ? 'rgba(255,255,255,0.65)' : 'rgba(29,25,22,0.62)';
  const accent = ORANGE;

  const hotelsById = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const ctx: MakerContext = useMemo(() => {
    const tripHotelIds = tripCollections.flatMap((t) => t.hotelIds);
    const ids = [...new Set([...tripHotelIds, ...shortlist])];
    return {
      trips: tripCollections.map((t) => ({ id: t.id, name: t.name, hotels: t.hotelIds })),
      hotels: ids.map((id) => hotelsById.get(id)).filter((h): h is Hotel => Boolean(h)).map((h) => ({ id: h.id, name: h.name })),
    };
  }, [tripCollections, shortlist, hotelsById]);

  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [recipe, setRecipe] = useState<WidgetRecipe | null>(null);
  const [saved, setSaved] = useState<WidgetRecipe[]>([]);
  const [size, setSize] = useState<Size>('medium');
  const [justSaved, setJustSaved] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lap = useLaptop();
  /** open a saved widget to change it, and bring the editor into view (Oliver 16 Dec: "is there any way to edit it?") */
  const openSaved = (r: WidgetRecipe) => { selectionTick(); setRecipe(r); setJustSaved(false); setText(''); scrollRef.current?.scrollTo({ y: 0, animated: true }); };

  const reload = useCallback(() => {
    void loadRecipes().then((list) => {
      setSaved(list);
      if (edit && !recipe) {
        const r = list.find((x) => x.id === edit);
        if (r) setRecipe(r);
      }
    });
  }, [edit, recipe]);
  useEffect(reload, [reload]);

  const preview = useMemo(() => (recipe ? previewCustomWidget(recipe) : null), [recipe]);
  /** what you picked that the picture leaves out, and why (Oliver, 31 Dec 2026: "it's not clear why sometimes the information isn't
   *  shown"): nothing to show yet, or no room on a watch, which is asked of the watch picture itself: the same with and without it */
  const leftOut = useMemo(() => {
    const none: string[] = [], noRoom: string[] = [];
    if (!recipe || !preview) return { none, noRoom };
    const face = (blocks: WidgetBlock[]) => {
      const w = previewCustomWidget({ ...recipe, blocks });
      if (!w) return '';
      const f = WEAR_READY ? wearFace(w, undefined, HOTELS_UNDER) : watchFace(w, undefined, HOTELS_UNDER);
      return [f.big, ...f.lines].join('|');
    };
    for (const b of recipe.blocks) {
      const name = BLOCKS.find((x) => x.id === b)?.label;
      const alone = previewCustomWidget({ ...recipe, blocks: [b] });
      if (!name || !alone) continue;
      if (!alone.rows?.length && (!alone.hero || alone.hero.symbol === 'sparkles')) none.push(t(name));
      else if (size === 'watch' && recipe.blocks.length > 1 && face(recipe.blocks) === face(recipe.blocks.filter((x) => x !== b))) noRoom.push(t(name));
    }
    return { none, noRoom };
  }, [recipe, preview, size]);

  const make = async (words: string) => {
    const q = words.trim();
    if (!q) return;
    lightImpact();
    setBusy(true);
    setJustSaved(false);
    if (ANY_WATCH && /watch/i.test(q)) setSize('watch');
    try {
      const { recipe: made, usedAI } = await recipeFromText(q, ctx, recipe);
      // before 1.4.6 the widgets have no Colour look or hotel cards: keep to what the Home Screen can draw
      const r: WidgetRecipe = CARDS_READY ? (made.look === 'map' && !MAP_READY ? { ...made, look: 'photo' } : made) : { ...made, look: made.look === 'colour' ? 'dark' : made.look };
      setRecipe(r);
      setText('');
      // asked for a look it already has: say so, or the tap seems to have done nothing
      const asked = lookAsked(q);
      const same = !!recipe && !!asked && asked === recipe.look && JSON.stringify(r.blocks) === JSON.stringify(recipe.blocks);
      setNote(same ? (asked === 'dark' ? t('It is already dark.') : asked === 'light' ? t('It is already light.') : null) : usedAI ? null : ai.available ? t('Made from your words. Change anything below.') : t('Pick what it shows below.'));
    } finally {
      setBusy(false);
    }
  };

  const change = (patch: Partial<WidgetRecipe>) => {
    selectionTick();
    setJustSaved(false);
    setRecipe((r) => {
      const base: WidgetRecipe = r ?? { id: newRecipeId(), name: ctx.trips[0]?.name ?? t('My widget'), subject: { kind: 'trip' }, blocks: defaultBlocks({ kind: 'trip' }), look: 'photo', accent: 'coral', created: Date.now() };
      const next = { ...base, ...patch };
      return { ...next, blocks: fitBlocks(next.subject, next.blocks, true) };
    });
  };

  const toggleBlock = (b: WidgetBlock) => {
    if (!recipe) return change({ blocks: [b] });
    const has = recipe.blocks.includes(b);
    change({ blocks: has ? recipe.blocks.filter((x) => x !== b) : [...recipe.blocks, b] });
  };

  const setSubject = (s: WidgetSubject, name: string) => {
    // a comparison starts with its own blocks (how far apart, who is closest) and the map; leaving it drops them again
    const pairChange = s.kind === 'compare' || recipe?.subject.kind === 'compare';
    change({ subject: s, name, blocks: recipe?.blocks.length && !pairChange ? recipe.blocks : defaultBlocks(s), ...(s.kind === 'compare' && MAP_READY ? { look: 'map' as const } : {}) });
  };

  const save = async () => {
    if (!recipe) return;
    lightImpact();
    await saveRecipe(recipe);
    setJustSaved(true);
    reload();
  };

  const subjects: { s: WidgetSubject; name: string; key: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { s: { kind: 'trip' }, name: t('Next trip'), key: 'next', icon: 'airplane-outline' },
    ...ctx.trips.slice(0, 8).map((tr) => ({ s: { kind: 'trip', tripId: tr.id } as WidgetSubject, name: tr.name, key: `t-${tr.id}`, icon: 'map-outline' as const })),
    ...ctx.hotels.slice(0, 10).map((h) => ({ s: { kind: 'hotel', hotelId: h.id } as WidgetSubject, name: h.name, key: `h-${h.id}`, icon: 'bed-outline' as const })),
    { s: { kind: 'shortlist' }, name: t('My shortlist'), key: 'shortlist', icon: 'heart-outline' },
    { s: { kind: 'compare' }, name: t('Your comparison'), key: 'compare', icon: 'swap-horizontal-outline' },
  ];
  const subjectKey = (s?: WidgetSubject) => (!s ? '' : s.kind === 'compare' ? 'compare' : s.kind === 'shortlist' ? 'shortlist' : s.kind === 'hotel' ? `h-${s.hotelId}` : s.tripId ? `t-${s.tripId}` : 'next');

  const previewW = Math.min(winW - 32 - insets.left - insets.right, 420);

  /** photos to put behind it: this trip's hotels first, then the user's other trip and shortlist hotels */
  const bgChoices = useMemo(() => {
    const s = recipe?.subject;
    const own = !s || s.kind === 'compare' ? [] : s.kind === 'hotel' ? [s.hotelId] : s.kind === 'shortlist' ? shortlist : (s.tripId ? tripCollections.find((x) => x.id === s.tripId) : tripCollections[0])?.hotelIds ?? [];
    const ids = [...new Set([...own, ...ctx.hotels.map((h) => h.id)])];
    return ids.map((id) => hotelsById.get(id)).filter((h): h is Hotel => Boolean(h && widgetPhotoUrl(h))).slice(0, 16);
  }, [recipe?.subject, shortlist, tripCollections, ctx.hotels, hotelsById]);

  const watchW = Math.min(winW, 720) - 64 - insets.left - insets.right, watchCols = watchW >= 500 ? 4 : 2;
  const watchTile = Math.floor((watchW - 10 * (watchCols - 1)) / watchCols) - 1;
  const watchFaces = useMemo(() => (ANY_WATCH ? WATCH_STARTS.map((x) => previewCustomWidget({ id: 'start', name: ctx.trips[0]?.name ?? '', subject: { kind: 'trip' }, blocks: x.blocks, look: x.look, accent: 'coral', created: 0 })) : []), [ctx]);
  /** only what this trip really has: no weather yet, no weather button; an even number so no hole is left */
  const watchStarts = useMemo(() => {
    const has = WATCH_STARTS.map((x, i) => ({ x, w: watchFaces[i] })).filter(({ x, w }) => {
      const h = w?.hero ?? w?.tiles[0];
      if (!w || !x.blocks.length) return Boolean(w);
      if (!h || h.value === t('Nothing yet') || h.value === 'Nothing yet') return false;
      return x.key === 'weather' ? h.value.includes('°') : x.key === 'flight' ? Boolean(h.airlineLogoKey || h.symbol?.startsWith('airplane')) : true;
    });
    return watchCols === 2 && has.length === 3 ? has.slice(0, 2) : has;
  }, [watchFaces, watchCols]);
  const watchWords = WEAR_READY ? t('Android watch') : t('Apple Watch');
  const WatchPicture = WEAR_READY ? WearPreview : WatchPreview;
  const watchCard = ANY_WATCH ? (
    <View style={[styles.askCard, { backgroundColor: card }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="watch-outline" size={20} color={accent} />
        <Text style={[styles.h2, { color: label, flex: 1 }]}>{watchWords}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {watchStarts.map(({ x, w }) => (
          <Pressable key={x.key} onPress={() => { selectionTick(); setSize('watch'); setRecipe(startOf(x, ctx.trips[0]?.name ?? t('My widget'))); setJustSaved(false); setText(''); scrollRef.current?.scrollTo({ y: 0, animated: true }); }} accessibilityRole="button" accessibilityLabel={`${watchWords}. ${t(x.name)}`} style={({ pressed }) => [{ width: watchTile, gap: 5 }, pressed && { opacity: 0.7 }]}>
            {w ? <WatchPicture w={w} hotelsById={hotelsById} width={watchTile} /> : null}
            <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: label, textAlign: 'center' }}>{t(x.name)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  ) : null;

  const placePic = regionalPhotoForKey(preview?.regionKey);
  const isSaved = Boolean(recipe && saved.some((x) => x.id === recipe.id));
  /** Your widgets: at the top when nothing is open, so a made widget is easy to find and change again */
  const savedList = saved.length ? (
    <View style={[styles.askCard, { backgroundColor: card }]}>
      <Text style={[styles.h3, { color: label }]}>{t('Your widgets')}</Text>
      {saved.map((r) => {
        const open = recipe?.id === r.id;
        return (
          <View key={r.id} style={styles.savedRow}>
            <Pressable style={({ pressed }) => [{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed && { opacity: 0.6 }]} onPress={() => openSaved(r)} accessibilityRole="button" accessibilityLabel={t('Edit {0}', { 0: r.name })}>
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: (r.accent !== 'coral' && ACCENTS.find((a) => a.id === r.accent)?.colour) || ORANGE, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="apps" size={17} color="#fff" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[styles.rowTitle, { color: label, fontSize: 15 }]}>{r.name}</Text>
                <Text numberOfLines={1} style={[styles.small, { color: secondary }]}>{r.blocks.length ? r.blocks.map((b) => t(BLOCKS.find((x) => x.id === b)?.label ?? b)).join(' · ') : t('Just the photo')}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: open ? accent : isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)' }}>
                <Ionicons name={open ? 'checkmark' : 'pencil'} size={13} color={open ? '#fff' : accent} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: open ? '#fff' : accent }}>{open ? t('Editing') : t('Edit')}</Text>
              </View>
            </Pressable>
            <Pressable onPress={() => { lightImpact(); void deleteRecipe(r.id).then(reload); if (recipe?.id === r.id) setRecipe(null); }} accessibilityRole="button" accessibilityLabel={t('Remove')} hitSlop={10}>
              <Ionicons name="trash-outline" size={20} color={secondary} />
            </Pressable>
          </View>
        );
      })}
    </View>
  ) : null;

  return (
    <>
      <Stack.Screen options={{ title: t('Make a widget'), headerShown: true, headerBackTitle: t('Back'), headerTintColor: isDark ? '#FFFFFF' : ORANGE, headerStyle: { backgroundColor: bg }, headerTitleStyle: { color: label }, headerShadowVisible: false, contentStyle: { backgroundColor: bg } }} />
      <ScrollView keyboardDismissMode="on-drag"
        ref={scrollRef}
        style={[{ flex: 1, backgroundColor: bg }, lap.body]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingBottom: insets.bottom + 40, gap: 18, maxWidth: 720, width: '100%', alignSelf: 'center' }}
      >
        {!recipe ? savedList : null}
        {!recipe ? watchCard : null}
        <View style={[styles.askCard, { backgroundColor: card }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="sparkles" size={18} color={accent} />
            <Text numberOfLines={1} style={[styles.h2, { color: label, flex: 1 }]}>{recipe ? (isSaved ? t('Editing {0}', { 0: preview?.title ?? recipe.name }) : t('Change it')) : saved.length ? t('Make a new one') : t('What should it show?')}</Text>
            {recipe ? (
              <Pressable onPress={() => { selectionTick(); setRecipe(null); setJustSaved(false); setText(''); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('New widget')} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Ionicons name="add" size={16} color={accent} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: accent }}>{t('New')}</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={[styles.body, { color: secondary }]}>
            {recipe
              ? t('Say what to change, like "make it dark" or "add the weather".')
              : ai.available
                ? t('Say it in your own words. The AI on your phone builds it from your trips and hotels: free, private and nothing made up.')
                : t('Say it in your own words, or pick below. StayOdds builds it from your trips and hotels.')}
          </Text>
          <View style={[styles.inputRow, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)' }]}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={recipe ? t('Make it darker…') : t('Countdown to Thailand with the weather…')}
              placeholderTextColor={secondary}
              style={[styles.input, { color: label }]}
              returnKeyType="go"
              onSubmitEditing={() => void make(text)}
              multiline={false}
            />
            <Pressable onPress={() => void make(text)} disabled={busy || !text.trim()} accessibilityRole="button" accessibilityLabel={t('Make it')} style={[styles.goBtn, { backgroundColor: text.trim() ? ORANGE : isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)' }]}>
              {busy ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="arrow-up" size={20} color="#fff" />}
            </Pressable>
          </View>
          {!recipe ? (
            <View style={{ gap: 8 }}>
              {makerSuggestions(ctx).map((s) => (
                <Pressable key={s} onPress={() => void make(s)} style={({ pressed }) => [styles.suggestion, { borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)' }, pressed && { opacity: 0.6 }]}>
                  <Ionicons name="sparkles-outline" size={14} color={accent} />
                  <Text style={[styles.suggestionText, { color: label }]}>{s}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {note ? <Text style={[styles.small, { color: secondary }]}>{note}</Text> : null}
        </View>

        {recipe ? (
          <>
            <View style={{ alignItems: 'center', gap: 12 }}>
              <View style={[styles.segment, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
                {((ANY_WATCH ? ['small', 'medium', 'large', 'watch'] : ['small', 'medium', 'large']) as Size[]).map((s) => (
                  <Pressable key={s} onPress={() => { selectionTick(); setSize(s); }} style={[styles.segmentItem, WEAR_READY && { paddingHorizontal: 11 }, size === s && { backgroundColor: isDark ? '#3A3430' : '#fff' }]}>
                    <Text style={[styles.segmentText, { color: label }]}>{s === 'small' ? t('Small') : s === 'medium' ? t('Medium') : s === 'large' ? t('Large') : WEAR_READY ? t('My watch') : t('Watch')}</Text>
                  </Pressable>
                ))}
              </View>
              {lap.on && preview ? null : preview && size === 'watch' ? (
                // on black, as on a watch: the light one was lost on the cream page
                <View style={{ backgroundColor: '#000000', borderRadius: 40, padding: 14 }}>
                  <WatchPicture w={preview} hotelsById={hotelsById} width={Math.min(previewW, 344) - 28} />
                </View>
              ) : preview ? (
                <WidgetPreview w={preview} size={size} hotelsById={hotelsById} width={previewW} />
              ) : (
                <Text style={[styles.body, { color: secondary }]}>{t('The preview shows once StayOdds has loaded your trips.')}</Text>
              )}
            </View>

            <View style={[styles.askCard, { backgroundColor: card }]}>
              <Text style={[styles.h3, { color: label }]}>{t('About')}</Text>
              {/* one whole row: a long trip has a dozen hotels, and their names ran past the box */}
              <ChipRow items={subjects.map((x) => ({ k: x.key, name: x.name, icon: x.icon }))} value={subjectKey(recipe.subject)} onPick={(k) => { const x = subjects.find((y) => y.key === k); if (x) setSubject(x.s, x.name); }} />
              <Text style={[styles.h3, { color: label }]}>{t('Shows')}</Text>
              <View style={styles.wrap}>
                {BLOCKS.filter((b) => fitBlocks(recipe.subject, [b.id]).includes(b.id) || recipe.blocks.includes(b.id)).map((b) => {
                  const i = recipe.blocks.indexOf(b.id);
                  return <Chip key={b.id} label={t(b.label)} icon={b.icon as keyof typeof Ionicons.glyphMap} on={i >= 0} number={i >= 0 ? i + 1 : undefined} onPress={() => toggleBlock(b.id)} dark={isDark} />;
                })}
              </View>
              <Text style={[styles.small, { color: secondary }]}>{size === 'watch' ? t('Number 1 is the big one. One or two more fit under it.') : t('Number 1 is the big one. Up to four, or none for just the photo.')}</Text>
              {leftOut.none.length ? <Text style={[styles.small, { color: label, fontWeight: '700' }]}>{t('Nothing to show yet: {0}', { 0: leftOut.none.join(', ') })}</Text> : null}
              {leftOut.noRoom.length ? <Text style={[styles.small, { color: label, fontWeight: '700' }]}>{t('No room on the watch: {0}. Make it number 1 to see it.', { 0: leftOut.noRoom.join(', ') })}</Text> : null}
              {CARDS_READY && size !== 'watch' && recipe.blocks.some(isHotelsBlock) ? (
                <>
                  <Text style={[styles.h3, { color: label }]}>{t('Hotel photos')}</Text>
                  <View style={styles.wrap}>
                    <Chip label={t('Small')} icon="list-outline" on={!hotelsAsCards(recipe)} onPress={() => change({ hotelSize: 'list' })} dark={isDark} />
                    <Chip label={t('Large')} icon="images-outline" on={hotelsAsCards(recipe)} onPress={() => change({ hotelSize: 'big' })} dark={isDark} />
                  </View>
                </>
              ) : null}
              <Text style={[styles.h3, { color: label }]}>{t('Look')}</Text>
              <View style={styles.wrap}>
                {/* the watch has no map, no accent colours and no big hotel cards: only what works there is offered (Oliver, 31 Dec 2026) */}
                {(size === 'watch' ? (WEAR_READY ? (['photo', 'colour', 'dark'] as const) : (['photo', 'colour', 'dark', 'light'] as const)) : MAP_READY ? (['photo', 'map', 'colour', 'dark', 'light'] as const) : CARDS_READY ? (['photo', 'colour', 'dark', 'light'] as const) : (['photo', 'dark', 'light'] as const)).map((l) => (
                  <Chip key={l} label={l === 'photo' ? t('Photo') : l === 'map' ? t('Map') : l === 'colour' ? t('Colour') : l === 'dark' ? t('Dark') : t('Light')} icon={l === 'photo' ? 'image-outline' : l === 'map' ? 'map-outline' : l === 'colour' ? 'color-palette-outline' : l === 'dark' ? 'moon-outline' : 'sunny-outline'} on={recipe.look === l || (size === 'watch' && l === 'photo' && recipe.look === 'map') || (WEAR_READY && size === 'watch' && l === 'dark' && recipe.look === 'light')} onPress={() => change({ look: l })} dark={isDark} />
                ))}
              </View>
              {(recipe.look === 'photo' || (size === 'watch' && recipe.look === 'map')) && (bgChoices.length > 1 || placePic) ? (
                <>
                  <Text style={[styles.h3, { color: label }]}>{t('Background')}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {placePic ? (
                      <Pressable onPress={() => change({ backgroundPlace: true, backgroundHotelId: undefined })} accessibilityRole="button" accessibilityLabel={t('The place')} accessibilityState={{ selected: !!recipe.backgroundPlace }} style={{ width: 92, gap: 4 }}>
                        <View style={[styles.bgThumb, { borderColor: recipe.backgroundPlace ? ORANGE : 'transparent' }]}>
                          <Image source={placePic} style={StyleSheet.absoluteFill} contentFit="cover" />
                          {recipe.backgroundPlace ? (
                            <View style={styles.bgTick}>
                              <Ionicons name="checkmark" size={13} color="#fff" />
                            </View>
                          ) : null}
                        </View>
                        <Text numberOfLines={1} style={[styles.small, { color: recipe.backgroundPlace ? label : secondary, fontWeight: recipe.backgroundPlace ? '700' : '500' }]}>{t('The place')}</Text>
                      </Pressable>
                    ) : null}
                    {bgChoices.map((h) => {
                      const on = !recipe.backgroundPlace && (recipe.backgroundHotelId ?? preview?.photoHotelId) === h.id;
                      const uri = widgetPhotoUrl(h);
                      return (
                        <Pressable key={h.id} onPress={() => change({ backgroundHotelId: h.id, backgroundPlace: undefined })} accessibilityRole="button" accessibilityLabel={h.name} accessibilityState={{ selected: on }} style={{ width: 92, gap: 4 }}>
                          <View style={[styles.bgThumb, { borderColor: on ? ORANGE : 'transparent' }]}>
                            {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                            {on ? (
                              <View style={styles.bgTick}>
                                <Ionicons name="checkmark" size={13} color="#fff" />
                              </View>
                            ) : null}
                          </View>
                          <Text numberOfLines={1} style={[styles.small, { color: on ? label : secondary, fontWeight: on ? '700' : '500' }]}>{h.name}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}
              {size === 'watch' ? null : <View style={{ flexDirection: 'row', gap: 12, paddingTop: 4 }}>
                {ACCENTS.map((a) => (
                  <Pressable hitSlop={4} key={a.id} onPress={() => change({ accent: a.id })} accessibilityRole="button" accessibilityLabel={a.id} style={[styles.swatch, { backgroundColor: a.colour, borderColor: recipe.accent === a.id ? label : 'transparent' }]} />
                ))}
              </View>}
              <Text style={[styles.h3, { color: label }]}>{t('Name')}</Text>
              <TextInput value={recipe.name} onChangeText={(name) => change({ name: name.slice(0, 30) })} style={[styles.nameInput, { color: label, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)' }]} />
            </View>

            <Pressable onPress={() => void save()} accessibilityRole="button" style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.85 }]}>
              <Ionicons name={justSaved ? 'checkmark-circle' : 'add-circle'} size={20} color="#fff" />
              <Text style={styles.saveText}>{justSaved ? t('Saved to My Widget') : saved.some((x) => x.id === recipe.id) ? t('Save changes') : t('Add to My Widget')}</Text>
            </Pressable>
            {justSaved ? (
              <>
              {WATCH_READY ? (
                <View style={[styles.askCard, { backgroundColor: card }]}>
                  <Text style={[styles.h3, { color: label }]}>{t('Put it on your Apple Watch')}</Text>
                  <Text style={[styles.body, { color: secondary }]}>{t('Touch and hold your watch face, tap Edit and swipe to the pieces on it. Tap one, turn the crown to StayOdds and choose My Widget.')}</Text>
                  <Text style={[styles.body, { color: label }]}>{t('Your watch can take a few seconds. Lower your wrist, then look again.')}</Text>
                </View>
              ) : WEAR_READY ? (
                <View style={[styles.askCard, { backgroundColor: card }]}>
                  <Text style={[styles.h3, { color: label }]}>{t('Put it on your Android watch')}</Text>
                  <Text style={[styles.body, { color: secondary }]}>{t('On your watch, swipe left from the watch face. Touch and hold a tile, tap + and choose My Widget from StayOdds. It shows the widget you saved last.')}</Text>
                  <Text style={[styles.body, { color: label }]}>{t('Your watch can take a few seconds. Lower your wrist, then look again.')}</Text>
                </View>
              ) : null}
              <View style={[styles.askCard, { backgroundColor: card }]}>
                <Text style={[styles.h3, { color: label }]}>{t('Put it on your Home Screen')}</Text>
                <Text style={[styles.body, { color: secondary }]}>
                  {IOS
                    ? t('Touch and hold your Home Screen, tap Edit, then Add Widget. Find StayOdds and choose My Widget. It shows your newest one; to pick another, touch and hold the widget and tap Edit Widget.')
                    : t('Touch and hold your home screen, tap Widgets, find StayOdds and drag My Widget out. To pick another of yours, touch and hold it and tap the pencil.')}
                </Text>
              </View>
              </>
            ) : null}
            <Pressable onPress={() => { setRecipe(null); setJustSaved(false); setNote(null); }} style={{ alignSelf: 'center', padding: 8 }}>
              <Text style={[styles.link, { color: accent }]}>{t('Start a new one')}</Text>
            </Pressable>
          </>
        ) : null}

        {recipe ? savedList : null}
      </ScrollView>
      {/* half folded like a laptop: your widget as it looks over a photo, while you change it below */}
      <LaptopTop lap={lap}>
        {({ w, h }) => (
          <>
            <LaptopPlace k="iceland" />
            {recipe && preview && size === 'watch' ? (
              <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
                <WatchPicture w={preview} hotelsById={hotelsById} width={Math.min(w - 48, 330)} />
              </View>
            ) : recipe && preview ? (
              <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
                <WidgetPreview w={preview} size={size} hotelsById={hotelsById} width={Math.min(w - 48, 440, Math.floor(((h - 32) * 360) / (size === 'large' ? 378 : 170)))} />
              </View>
            ) : null}
          </>
        )}
      </LaptopTop>
    </>
  );
}

const styles = StyleSheet.create({
  askCard: { borderRadius: 22, padding: 16, gap: 12 },
  h2: { fontSize: 19, fontWeight: '800' },
  h3: { fontSize: 15, fontWeight: '800', marginTop: 2 },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  link: { fontSize: 15, fontWeight: '700' },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingLeft: 14, paddingRight: 6, minHeight: 52 },
  input: { flex: 1, fontSize: 16, paddingVertical: 12 },
  goBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  suggestionText: { fontSize: 14, fontWeight: '600', flex: 1 },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segmentItem: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 9 },
  segmentText: { fontSize: 14, fontWeight: '700' },
  widget: { borderRadius: 24, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  textShadow: { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  title: { fontSize: 15, fontWeight: '900' },
  subtitle: { fontSize: 11, fontWeight: '600', textAlign: 'right', maxWidth: 140 },
  tileLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  tileValue: { fontWeight: '900', fontVariant: ['tabular-nums'] },
  tileDetail: { fontSize: 11, fontWeight: '600' },
  heroValue: { fontWeight: '900', fontVariant: ['tabular-nums'] },
  smallLine: { fontSize: 12, fontWeight: '800' },
  rowThumb: { width: 34, height: 34, borderRadius: 7, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.15)' },
  rowTitle: { fontSize: 13, fontWeight: '800' },
  rowValue: { fontSize: 15, fontWeight: '900' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { fontSize: 14, fontWeight: '700' },
  chipNumber: { width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  chipNumberText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 3 },
  nameInput: { fontSize: 16, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: ORANGE, borderRadius: 18, paddingVertical: 15 },
  saveText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  bgThumb: { width: 92, height: 62, borderRadius: 12, overflow: 'hidden', borderWidth: 3, backgroundColor: 'rgba(0,0,0,0.1)' },
  bgTick: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' },
});
