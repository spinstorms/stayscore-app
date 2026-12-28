import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import type { ImageSource } from 'expo-image';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG, useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { brandLogoSource } from '../lib/widgetSync';
import { BrandPlate } from './BrandPlate';
import { GapTag, ScorePlate } from './GapChip';
import { PressableBounce, Rise } from './Motion';
import { Image } from './SafeImage';

/**
 * A hotel on an open folding phone (Oliver, 27 Dec 2026, "photos you tap"): a wall of its photos, each with one answer on it.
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
}

const SHADE = 'linear-gradient(to bottom, rgba(18,15,13,0) 28%, rgba(18,15,13,0.84) 100%)';
const onPhoto = { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 } as const;
const GAP = 12;

/** the picture to draw, and what to do when it doesn't load */
function useLivePhoto(photo: Photo) {
  const key = JSON.stringify(photo.source ?? null);
  const [bad, setBad] = useState<string | null>(null);
  const source = bad === key && photo.backup ? photo.backup : photo.source;
  return { source, placeholder: photo.placeholder, onError: () => setBad(key) };
}

export function Pic({ photo, shade = true }: { photo: Photo; shade?: boolean }) {
  const live = useLivePhoto(photo);
  return (
    <>
      <Image {...live} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={160} />
      {shade ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: SHADE, experimental_backgroundImage: SHADE } as object]} /> : null}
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

function Words({ x, bigSize = 30 }: { x: WallTopic; bigSize?: number }) {
  return (
    <View pointerEvents="none" style={st.words}>
      <Text style={[onPhoto, { fontSize: 15, lineHeight: 19, fontWeight: '800' }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t(x.label)}</Text>
      {x.big ? <Text style={[onPhoto, { fontSize: bigSize, lineHeight: bigSize * 1.16, fontWeight: HEAVY, letterSpacing: -0.8 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.15}>{x.big}</Text> : null}
      {x.sub ? <Text style={[onPhoto, { fontSize: 15, lineHeight: 19, fontWeight: '600' }]} numberOfLines={x.big ? 2 : 4} maxFontSizeMultiplier={1.2}>{x.sub}</Text> : null}
    </View>
  );
}

export function HotelPhotoWall<K extends string>({ hotel, score, photo, count, alert, topics, padding, onPick, onPhotos, onHold }: {
  hotel: Hotel;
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
}) {
  const { colors } = useThemeColors();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const tile = (x: WallTopic<K>, i: number, style: object) => (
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
        style={st.tile}
      >
        <Pic photo={x.photo} />
        <Words x={x} />
      </PressableBounce>
    </Rise>
  );
  // two beside the big photo, the rest in a row under it
  const side = topics.slice(0, 2);
  const row = topics.slice(2);
  const top = Math.round((box.h - GAP) * 0.6);
  return (
    <View style={{ flex: 1, backgroundColor: colors.sand, paddingLeft: padding.left, paddingRight: padding.right, paddingTop: padding.top, paddingBottom: padding.bottom }}>
      <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
        {box.h ? (
          <View style={{ gap: GAP }}>
            <View style={{ flexDirection: 'row', gap: GAP, height: top }}>
              <Rise i={0} style={{ flex: 1.42 }}>
                <PressableBounce scaleTo={0.98} wrapStyle={{ flex: 1 }} accessibilityRole="imagebutton" accessibilityLabel={`${hotel.name}, ${t('Photos')}`} onPress={onPhotos} onLongPress={onHold} delayLongPress={380} style={st.tile}>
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
                  <View pointerEvents="none" style={[st.words, { flexDirection: 'row', alignItems: 'flex-end', gap: 12 }]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      {alert ? (
                        <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 6, backgroundColor: alert.danger ? '#B91C1C' : '#9A4A07' }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>{alert.text}</Text>
                        </View>
                      ) : null}
                      <Text accessibilityRole="header" style={[onPhoto, { fontSize: hotel.name.length > 30 ? 25 : 31, lineHeight: hotel.name.length > 30 ? 29 : 36, fontWeight: STRONG, letterSpacing: -0.7 }]} numberOfLines={3} maxFontSizeMultiplier={1.15}>{hotel.name}</Text>
                      <Text style={[onPhoto, { fontSize: 15.5, lineHeight: 20, fontWeight: '600', marginTop: 2 }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>{[hotel.location, hotel.country].filter(Boolean).join(', ')}</Text>
                    </View>
                    {score != null ? <ScorePlate value={score} size={38} hotel={hotel} /> : null}
                  </View>
                </PressableBounce>
              </Rise>
              <View style={{ flex: 1, gap: GAP }}>{side.map((x, i) => tile(x, i, { flex: 1 }))}</View>
            </View>
            <View style={{ flexDirection: 'row', gap: GAP, height: box.h - GAP - top }}>{row.map((x, i) => tile(x, i + 2, { flex: 1 }))}</View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** the tapped photo, stretched across the top of its page */
export function HotelWallBand({ topic, height, score, hotel }: { topic: WallTopic; height: number; score: number | null; hotel: Hotel }) {
  return (
    <Rise key={topic.k} i={0} style={{ height }}>
      <View style={st.tile}>
        <Pic photo={topic.photo} />
        <View pointerEvents="none" style={[st.topRow, { alignItems: 'center' }]}>
          <Text style={[onPhoto, { flex: 1, fontSize: 17, lineHeight: 22, fontWeight: STRONG }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{hotel.name}</Text>
          <GapTag hotel={hotel} size={14} />
          {score != null ? <ScorePlate value={score} size={25} logoFor={hotel} /> : null}
        </View>
        <Words x={topic} bigSize={44} />
      </View>
    </Rise>
  );
}

/** the other photos along the bottom, and the wall itself first */
export function HotelWallStrip<K extends string>({ topics, value, photo, onPick, onWall, padding }: { topics: WallTopic<K>[]; value: K; photo: Photo; onPick: (k: K) => void; onWall: () => void; padding: { left: number; right: number; bottom: number } }) {
  const { colors } = useThemeColors();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 10, backgroundColor: colors.sand, paddingTop: 10, paddingLeft: padding.left, paddingRight: padding.right, paddingBottom: padding.bottom }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Overview')} onPress={() => { lightImpact(); onWall(); }} style={({ pressed }) => [st.small, { width: 64, opacity: pressed ? 0.7 : 1 }]}>
        <Pic photo={photo} shade={false} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18,15,13,0.42)' }]} />
        <Ionicons name="grid" size={22} color="#FFFFFF" />
      </Pressable>
      {topics.map((x) => {
        const on = x.k === value;
        return (
          <Pressable
            key={x.k}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t(x.label)}
            onPress={() => {
              if (on) return;
              selectionTick();
              onPick(x.k);
            }}
            style={({ pressed }) => [st.small, { flex: 1, opacity: pressed ? 0.7 : 1 }]}
          >
            <Pic photo={x.photo} shade={false} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: on ? 'rgba(232,80,26,0.88)' : 'rgba(18,15,13,0.46)' }]} />
            <Text style={[onPhoto, { fontSize: 16, fontWeight: '800', paddingHorizontal: 6 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{t(x.label)}</Text>
          </Pressable>
        );
      })}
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
