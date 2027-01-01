import React, { Fragment, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ImageSource } from 'expo-image';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG, useThemeColors } from '../lib/theme';
import { cornersInset } from '../lib/floatBox';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { brandLogoSource } from '../lib/widgetSync';
import { BrandPlate } from './BrandPlate';
import { FitRow } from './FitRow';
import { GapTag, ScorePlate } from './GapChip';
import { PressableBounce, Rise } from './Motion';
import { Image } from './SafeImage';

/**
 * A hotel on every screen (Oliver, 27 Dec 2026, "photos you tap"; 28 Dec: "it shouldn't be only for foldable phones"):
 * a wall of its photos, each with one answer on it. Wide screens lay it side by side, phones one under the other (`tall`).
 * Tap one and it stretches across the top with everything about that subject under it; the others wait along the bottom.
 */
export interface WallTopic<K extends string = string> {
  k: K;
  /** English, translated here */
  label: string;
  big?: string;
  sub?: string;
  photo: Photo;
}
export interface Photo {
  source: ImageSource | number | undefined;
  placeholder?: ImageSource | number;
  /** shown when the picture is no longer there, so a tile is never an empty box */
  backup?: ImageSource | number;
  /** the hotel's one small photo gone soft, while saving data: the tile keeps the place's colours and downloads nothing */
  soft?: boolean;
}

const SHADE = 'linear-gradient(to bottom, rgba(18,15,13,0) 28%, rgba(18,15,13,0.84) 100%)';
// a small tile is mostly words, so its shade starts higher up
const SHADE_SMALL = 'linear-gradient(to bottom, rgba(18,15,13,0) 0%, rgba(18,15,13,0.3) 40%, rgba(18,15,13,0.82) 100%)';
const onPhoto = { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 } as const;
const GAP = 12;
/** the row of round-cornered buttons under the tiles */
const TOOLS_H = 62;

/** the picture to draw, and what to do when it doesn't load */
function useLivePhoto(photo: Photo) {
  const key = JSON.stringify(photo.source ?? null);
  const [bad, setBad] = useState<string | null>(null);
  const source = bad === key && photo.backup ? photo.backup : photo.source;
  return { source, placeholder: photo.placeholder, onError: () => setBad(key) };
}

export function Pic({ photo, shade = true, small }: { photo: Photo; shade?: boolean; small?: boolean }) {
  const live = useLivePhoto(photo);
  return (
    <>
      <Image {...live} placeholderContentFit="cover" blurRadius={photo.soft ? (Platform.OS === 'ios' ? 28 : 14) : undefined} style={[StyleSheet.absoluteFill, photo.soft ? { transform: [{ scale: 1.12 }] } : null]} contentFit="cover" cachePolicy="memory-disk" transition={160} />
      {shade ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: small ? SHADE_SMALL : SHADE, experimental_backgroundImage: small ? SHADE_SMALL : SHADE } as object]} /> : null}
    </>
  );
}

/** a photo gone soft behind words: the box takes its colour from the place itself, never from a colour we picked (Oliver, 28 Dec 2026) */
export function Soft({ photo, isDark, veil = isDark ? 'rgba(20,18,16,0.62)' : 'rgba(255,255,255,0.66)' }: { photo: Photo; isDark: boolean; veil?: string }) {
  const live = useLivePhoto(photo);
  return (
    <>
      <Image {...live} placeholderContentFit="cover" blurRadius={Platform.OS === 'ios' ? 28 : 14} style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.12 }] }]} contentFit="cover" cachePolicy="memory-disk" transition={160} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: veil }]} />
    </>
  );
}

function Words({ x, bigSize = 30, left, right, narrow }: { x: WallTopic; bigSize?: number; left?: number; right?: number; /** a third of an open fold: a long place name takes two lines, never tiny letters */ narrow?: boolean }) {
  const two = !!narrow && (x.big?.length ?? 0) > 20;
  const size = two ? Math.round(bigSize * 0.76) : bigSize;
  return (
    <View pointerEvents="none" style={[st.words, left != null && { left }, right != null && { right }]}>
      <Text style={[onPhoto, { fontSize: 15, lineHeight: 19, fontWeight: '800' }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t(x.label)}</Text>
      {x.big ? <Text style={[onPhoto, { fontSize: size, lineHeight: size * 1.16, fontWeight: HEAVY, letterSpacing: two ? -0.4 : -0.8 }]} numberOfLines={two ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.15}>{x.big}</Text> : null}
      {x.sub ? <Text style={[onPhoto, { fontSize: 15, lineHeight: 19, fontWeight: '600' }]} numberOfLines={x.big ? 2 : 4} adjustsFontSizeToFit minimumFontScale={0.78} maxFontSizeMultiplier={1.2}>{x.sub}</Text> : null}
    </View>
  );
}

export function HotelPhotoWall<K extends string>({ hotel, score, photo, count, alert, topics, padding, onPick, onPhotos, onHold, tall, noHero, tools, corner, paddingless, onWhy }: {
  hotel: Hotel;
  /** a tap on the score: what it is made of */
  onWhy?: () => void;
  score: number | null;
  photo: Photo;
  /** how many photos the hotel has */
  count: number;
  /** "Closed for now" and the like */
  alert?: { text: string; danger: boolean };
  topics: WallTopic<K>[];
  padding: { left: number; right: number; top: number; bottom: number };
  onPick: (k: K) => void;
  onPhotos: () => void;
  onHold: () => void;
  /** a phone, a portrait tablet or the panel beside a list */
  tall?: boolean;
  /** half-folded: the photo already fills the half above the fold */
  noHero?: boolean;
  /** Directions, Map, Save and Share */
  tools?: React.ReactNode;
  /** a button in the photo's corner (Full screen, beside a list) */
  corner?: React.ReactNode;
  /** the photo runs to the screen's edges */
  paddingless?: boolean;
}) {
  const { colors, isDark } = useThemeColors();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const tile = (x: WallTopic<K>, i: number, style: object, corner?: object | null) => (
    <Rise key={x.k} i={i + 1} style={style}>
      <PressableBounce
        scaleTo={0.97}
        wrapStyle={{ flex: 1 }}
        accessibilityRole="button"
        accessibilityLabel={[t(x.label), x.big, x.sub].filter(Boolean).join(', ')}
        onPress={() => {
          lightImpact();
          onPick(x.k);
        }}
        style={[st.tile, corner]}
      >
        <Pic photo={x.photo} small={tall} />
        <Words x={x} bigSize={tall ? 25 : 30} narrow={!tall} />
      </PressableBounce>
    </Rise>
  );
  if (tall) {
    const wide = box.w - padding.left - padding.right >= 560;
    const pairs = wide ? 3 : 2;
    const rows: WallTopic<K>[][] = [];
    for (let i = 0; i < topics.length; i += pairs) rows.push(topics.slice(i, i + pairs));
    const rowH = wide ? Math.max(168, Math.round((box.h * 0.4 - (tools ? 92 : 0) - padding.bottom) / rows.length)) : 128;
    const last = rows[rows.length - 1]?.length === 1 ? 112 : rowH;
    const rest = (rows.length - 1) * (rowH + GAP) + last + GAP + (tools ? 92 : 0) + padding.bottom;
    // the photo takes what the tiles leave, so a phone's first screen is full to the last line
    const heroH = Math.min(Math.round(box.h * 0.62), Math.max(padding.top + 236, box.h - rest - 4));
    return (
      <View style={{ flex: 1, backgroundColor: colors.sand }} onLayout={(e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
        {box.h ? (
          <ScrollView showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: padding.bottom, gap: GAP }}>
            {noHero ? <View style={{ height: 4 }} /> : (
              <Rise i={0} style={{ height: heroH, ...(paddingless ? null : { marginLeft: padding.left, marginRight: padding.right, marginTop: 14 }) }}>
                <PressableBounce scaleTo={0.985} wrapStyle={{ flex: 1 }} accessibilityRole="imagebutton" accessibilityLabel={`${hotel.name}, ${t('Photos')}`} onPress={onPhotos} onLongPress={onHold} delayLongPress={380} style={[st.tile, paddingless ? { borderRadius: 0, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 } : null]}>
                  <Pic photo={photo} />
                  {/* the clock and the round buttons read on any photo */}
                  {paddingless && padding.top > 30 ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: padding.top + 24, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(18,15,13,0.5), rgba(18,15,13,0))' }} /> : null}
                  {/* folded Duo: the clock and buttons run down the right edge */}
                  {Platform.OS === 'ios' && padding.right > 60 ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: padding.right + 30, experimental_backgroundImage: `linear-gradient(to left, ${isDark ? 'rgba(20,19,18,0.8)' : 'rgba(18,15,13,0.55)'}, rgba(18,15,13,0))` }} /> : null}
                  <View pointerEvents="box-none" style={{ position: 'absolute', left: paddingless ? padding.left : 16, right: paddingless ? padding.right : 14, bottom: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
                    <View pointerEvents="none" style={{ flex: 1, minWidth: 0 }}>
                      {alert ? (
                        <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 6, backgroundColor: alert.danger ? '#B91C1C' : '#9A4A07' }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>{alert.text}</Text>
                        </View>
                      ) : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        {brandLogoSource(hotel.brand, hotel.id) ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={24} maxWidth={130} /> : null}
                        {count > 1 ? (
                          <View style={st.count}>
                            <Ionicons name="images-outline" size={13} color="#FFFFFF" />
                            <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.2}>{count}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text accessibilityRole="header" style={[onPhoto, { fontSize: hotel.name.length > 24 ? 24 : 30, lineHeight: hotel.name.length > 24 ? 28 : 35, fontWeight: STRONG, letterSpacing: -0.7 }]} numberOfLines={3} maxFontSizeMultiplier={1.2}>{hotel.name}</Text>
                      <Text style={[onPhoto, { fontSize: 15.5, lineHeight: 20, fontWeight: '600', marginTop: 2 }]} numberOfLines={3} maxFontSizeMultiplier={1.2}>{[hotel.location, hotel.country].filter(Boolean).join(', ')}</Text>
                    </View>
                    {score != null ? <ScorePlate value={score} size={36} hotel={hotel} onWhy={onWhy} /> : null}
                  </View>
                </PressableBounce>
                {corner ? <View style={{ position: 'absolute', right: 12, top: 12 }}>{corner}</View> : null}
              </Rise>
            )}
            {rows.map((r, i) => (
              <View key={r[0].k} style={{ flexDirection: 'row', gap: GAP, height: r.length === 1 && i ? last : rowH, marginLeft: padding.left, marginRight: padding.right }}>
                {r.map((x, j) => tile(x, i * pairs + j, { flex: 1 }))}
              </View>
            ))}
            {tools ? <View style={{ marginLeft: padding.left, marginRight: padding.right }}>{tools}</View> : null}
          </ScrollView>
        ) : null}
      </View>
    );
  }
  // two beside the big photo, the rest in a row under it
  const side = topics.slice(0, 2);
  const row = topics.slice(2);
  // Directions, Map, Save and Share are along the bottom here too, as on every other shape (they were one tap further in)
  const roomH = box.h - (tools ? TOOLS_H + GAP : 0);
  const top = Math.round((roomH - GAP) * 0.6);
  // the open Duo: nothing scrolls here, so the tiles in the screen's own corners follow them (the clock's side has none)
  const atLeft = padding.left <= 24;
  return (
    <View style={{ flex: 1, backgroundColor: colors.sand, paddingLeft: padding.left, paddingRight: padding.right, paddingTop: padding.top, paddingBottom: padding.bottom }}>
      <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
        {box.h ? (
          <View style={{ gap: GAP }}>
            <View style={{ flexDirection: 'row', gap: GAP, height: top }}>
              <Rise i={0} style={{ flex: 1.42 }}>
                <PressableBounce scaleTo={0.98} wrapStyle={{ flex: 1 }} accessibilityRole="imagebutton" accessibilityLabel={`${hotel.name}, ${t('Photos')}`} onPress={onPhotos} onLongPress={onHold} delayLongPress={380} style={[st.tile, atLeft && cornersInset(padding.left, 'topLeft')]}>
                  <Pic photo={photo} />
                  <View pointerEvents="none" style={st.topRow}>
                    {brandLogoSource(hotel.brand, hotel.id) ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={28} maxWidth={150} /> : <View />}
                    {count > 1 ? (
                      <View style={st.count}>
                        <Ionicons name="images-outline" size={13} color="#FFFFFF" />
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.2}>{count}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View pointerEvents="box-none" style={[st.words, { flexDirection: 'row', alignItems: 'flex-end', gap: 12 }]}>
                    <View pointerEvents="none" style={{ flex: 1, minWidth: 0 }}>
                      {alert ? (
                        <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 6, backgroundColor: alert.danger ? '#B91C1C' : '#9A4A07' }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>{alert.text}</Text>
                        </View>
                      ) : null}
                      <Text accessibilityRole="header" style={[onPhoto, { fontSize: hotel.name.length > 30 ? 25 : 31, lineHeight: hotel.name.length > 30 ? 29 : 36, fontWeight: STRONG, letterSpacing: -0.7 }]} numberOfLines={3} maxFontSizeMultiplier={1.15}>{hotel.name}</Text>
                      <Text style={[onPhoto, { fontSize: 15.5, lineHeight: 20, fontWeight: '600', marginTop: 2 }]} numberOfLines={3} maxFontSizeMultiplier={1.2}>{[hotel.location, hotel.country].filter(Boolean).join(', ')}</Text>
                    </View>
                    {score != null ? <ScorePlate value={score} size={38} hotel={hotel} onWhy={onWhy} /> : null}
                  </View>
                </PressableBounce>
              </Rise>
              <View style={{ flex: 1, gap: GAP }}>{side.map((x, i) => tile(x, i, { flex: 1 }))}</View>
            </View>
            <View style={{ flexDirection: 'row', gap: GAP, height: roomH - GAP - top }}>{row.map((x, i) => tile(x, i + 2, { flex: 1 }, !i && atLeft && !tools ? cornersInset(padding.left, 'bottomLeft') : null))}</View>
            {/* the row brings 14 points of its own above it, for a phone: the gap here is already there */}
            {tools ? <View style={{ marginTop: -14 }}>{tools}</View> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** the tapped photo, stretched across the top of its page */
export function HotelWallBand({ topic, height, score, hotel, bleed }: { topic: WallTopic; height: number; score: number | null; hotel: Hotel; /** a phone: the photo runs under the header, up to the screen's edges */ bleed?: { top: number; left: number; right: number } }) {
  return (
    <Rise key={topic.k} i={0} style={{ height: height + (bleed?.top ?? 0) }}>
      <View style={[st.tile, bleed && { borderRadius: 0, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 }]}>
        <Pic photo={topic.photo} />
        <View pointerEvents="none" style={[st.topRow, { alignItems: 'center' }, bleed && { top: bleed.top + 8, left: bleed.left, right: bleed.right }]}>
          <Text style={[onPhoto, { flex: 1, fontSize: 17, lineHeight: 22, fontWeight: STRONG }]} numberOfLines={bleed ? 2 : 1} maxFontSizeMultiplier={1.2}>{hotel.name}</Text>
          {/* a phone keeps the room for the name: guests against us is on the first page */}
          {bleed ? null : <GapTag hotel={hotel} size={14} />}
          {score != null ? <ScorePlate value={score} size={25} logoFor={hotel} /> : null}
        </View>
        <Words x={topic} bigSize={bleed ? 36 : 44} left={bleed?.left} right={bleed?.right} />
      </View>
    </Rise>
  );
}

/** the other photos along the bottom, and the wall itself first */
export function HotelWallStrip<K extends string>({ topics, value, photo, onPick, onWall, padding, narrow }: { narrow?: boolean; topics: WallTopic<K>[]; value: K; photo: Photo; onPick: (k: K) => void; onWall: () => void; padding: { left: number; right: number; bottom: number } }) {
  const { colors } = useThemeColors();
  const pick = (k: K) => {
    if (k === value) return;
    selectionTick();
    onPick(k);
  };
  const face = (name: string, on: boolean, pic: Photo, press: () => void, more?: boolean) => (
    <Pressable
      accessibilityRole={more ? 'button' : 'tab'}
      accessibilityState={{ selected: on }}
      accessibilityLabel={name}
      onPress={press}
      style={({ pressed }) => [st.small, narrow ? { minWidth: more ? 106 : 70, paddingHorizontal: 9 } : { flex: 1 }, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Pic photo={pic} shade={false} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: on ? 'rgba(232,80,26,0.88)' : 'rgba(18,15,13,0.46)' }]} />
      <Text style={[onPhoto, { fontSize: narrow ? 15.5 : 16, fontWeight: '800', paddingHorizontal: narrow ? 0 : 6 }]} numberOfLines={1} {...(narrow ? {} : { adjustsFontSizeToFit: true, minimumFontScale: 0.7 })} maxFontSizeMultiplier={1.2}>
        {name}{more ? <> <Ionicons name="chevron-down" size={14} color="#FFFFFF" /></> : null}
      </Text>
    </Pressable>
  );
  // the last button is as wide for "More" as for a page's name, so picking one never moves the others
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: narrow ? 8 : 10, backgroundColor: colors.sand, paddingTop: 10, paddingLeft: padding.left, paddingRight: padding.right, paddingBottom: padding.bottom }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Back to Quick view')} onPress={() => { lightImpact(); onWall(); }} style={({ pressed }) => [st.small, { width: narrow ? 52 : 64, opacity: pressed ? 0.7 : 1 }]}>
        <Pic photo={photo} shade={false} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18,15,13,0.42)' }]} />
        <Ionicons name="grid" size={22} color="#FFFFFF" />
      </Pressable>
      {narrow ? (
        // a phone: only whole buttons, the rest behind the last one (Oliver: no cut-off button rows)
        <FitRow
          style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}
          gap={8}
          value={value}
          onPick={pick}
          items={topics.map((x) => ({ k: x.k, name: t(x.label), el: face(t(x.label), x.k === value, x.photo, () => pick(x.k)) }))}
          more={(name, on, open) => face(name, on, on ? topics.find((x) => x.k === value)?.photo ?? photo : topics[topics.length - 1]?.photo ?? photo, open, true)}
        />
      ) : (
        topics.map((x) => <Fragment key={x.k}>{face(t(x.label), x.k === value, x.photo, () => pick(x.k))}</Fragment>)
      )}
    </View>
  );
}

const st = StyleSheet.create({
  tile: { flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: '#2A2420' },
  words: { position: 'absolute', left: 16, right: 14, bottom: 13 },
  topRow: { position: 'absolute', left: 14, right: 14, top: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(18,15,13,0.55)' },
  small: { height: 52, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#2A2420' },
});
