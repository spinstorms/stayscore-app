import React, { useEffect, useRef, useState } from 'react';
import { I18nManager, Platform, Pressable, ScrollView, StyleSheet, View, type LayoutRectangle } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { selectionTick } from '../../lib/haptics';
import { useReduceMotion } from '../../lib/reduceMotion';
import { t } from '../../lib/i18n';
import { HEAVY, STRONG } from '../../lib/theme';
import { Text } from '../../lib/TText';
import type { Shade } from '../../lib/weatherColours';
import { Ionicons } from '../../lib/SystemIcon';
import { Pic, type Photo } from '../HotelPhotoWall';
import { WordShade } from '../WordShade';
import type { SkyName } from './dayLook';

/** one month, or one day */
export interface RibbonItem { key: string; label: string; shade: Shade; /** its weather as a small picture; a starred one shows its star */ icon?: SkyName; star?: boolean; /** another stop's day: a lighter number, never a faded colour */ dim?: boolean; say: string }

// behind the words only, however tall they are: the photo above them stays light (Oliver, 28 Dec 2026: "inspired, not depressed"),
// and white words read on a white building too (Raffles Singapore). WordShade adds a softer pool behind each group of words.
const SHADE = 'linear-gradient(to bottom, rgba(8,34,48,0) 0%, rgba(8,34,48,0.24) 24%, rgba(8,34,48,0.34) 60%, rgba(8,34,48,0.62) 100%)';
const SHADE_UP = 64;
const SIDE = `linear-gradient(to ${I18nManager.isRTL ? 'left' : 'right'}, #1F3A43 0%, rgba(31,58,67,0) 45%)`;
const on = { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 9 } as const;

/** the coloured line you slide along: gold is dry, blue is wet (lib/weatherColours.ts) */
export function Ribbon({ items, at, onAt, w, slim }: { /** several lines under each other (Compare): thinner, letters on the last one only */ slim?: 'line' | 'last'; items: RibbonItem[]; at: number; onAt: (i: number) => void; w: number }) {
  const calm = useReduceMotion();
  const n = items.length;
  const seg = w / n;
  const h = slim ? 26 : w >= 620 ? 46 : 36;
  const x = useSharedValue(at * seg);
  useEffect(() => { x.set(calm ? at * seg : withSpring(at * seg, { duration: 320, dampingRatio: 0.82 })); }, [at, seg, calm, x]);
  // The finger is followed by an invisible sideways scroller over the line (three widths, resting in the middle). A scroller is the one
  // thing a page that swipes sideways, or the swipe back, never takes the finger from; scrolling the page past the line leaves it alone.
  const pad = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const from = useRef(0);
  const last = useRef(at);
  useEffect(() => { last.current = at; }, [at]);
  const go = (px: number) => {
    const k = Math.max(0, Math.min(n - 1, Math.floor(px / seg)));
    const i = I18nManager.isRTL ? n - 1 - k : k;
    if (i !== last.current) { last.current = i; selectionTick(); onAt(i); }
  };
  const rest = () => pad.current?.scrollTo({ x: w, animated: false });
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: I18nManager.isRTL ? -x.get() : x.get() }] }));
  const tw = Math.max(seg, 26);
  // a long trip: every second or third label, always the chosen one
  // a picture in every part while there is room for one, and a thin line between the parts
  const pic = slim ? 0 : Math.floor(Math.min(h * 0.56, seg - 6));
  const every = seg >= 38 ? 1 : seg >= 20 ? 1 : Math.ceil(20 / seg);
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={items[at].say}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onAt(Math.max(0, Math.min(n - 1, at + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
      style={{ width: w, paddingVertical: 8 }}
    >
      <View pointerEvents="none" style={{ height: h }}>
        <Animated.View entering={calm ? undefined : FadeIn.duration(420)} style={{ flexDirection: 'row', height: h, borderRadius: h / 2, overflow: 'hidden' }}>
          {items.map((b, i) => (
            <View key={b.key} style={{ width: seg, backgroundColor: b.shade.bg, alignItems: 'center', justifyContent: 'center' }}>
              {i && !slim && seg >= 9 ? <View style={{ position: 'absolute', start: 0, top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.55)' }} /> : null}
              {b.star ? <Text style={{ color: b.shade.ink, fontSize: h * 0.42, lineHeight: h * 0.55 }} maxFontSizeMultiplier={1}>★</Text> : b.icon && pic >= 11 ? <Ionicons name={b.icon} size={pic} color={b.shade.ink} /> : null}
            </View>
          ))}
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', start: (seg - tw) / 2, top: -6, width: tw, height: h + 12, borderRadius: 15, borderWidth: 4, borderColor: '#FFFFFF', boxShadow: '0 3px 12px rgba(0,0,0,0.4)' }, thumb]} />
      </View>
      {slim === 'line' ? null : <View pointerEvents="none" style={{ flexDirection: 'row', marginTop: 11 }}>
        {items.map((b, i) => (
          <Text key={b.key} style={[on, { width: seg, textAlign: 'center', fontSize: seg >= 44 ? 15 : 13, fontWeight: i === at ? HEAVY : b.dim ? '500' : STRONG }]} numberOfLines={1} adjustsFontSizeToFit={seg < 44} minimumFontScale={0.7} maxFontSizeMultiplier={1.1}>{i === at || i % every === 0 ? b.label : ''}</Text>
        ))}
      </View>}
      <ScrollView
        ref={pad}
        horizontal
        nestedScrollEnabled
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        overScrollMode="never"
        decelerationRate={0}
        scrollEventThrottle={16}
        contentOffset={{ x: w, y: 0 }}
        onLayout={rest}
        onScroll={(e) => { if (from.current) go(from.current + w - e.nativeEvent.contentOffset.x); }}
        onScrollEndDrag={() => { from.current = 0; rest(); }}
        style={[StyleSheet.absoluteFill, { direction: 'ltr' }]}
        contentContainerStyle={{ width: w * 3 }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Pressable style={{ width: w * 3 }} onPressIn={(e) => { from.current = Math.max(1, e.nativeEvent.locationX - w); }} onPress={(e) => { from.current = 0; go(e.nativeEvent.locationX - w); }} />
      </ScrollView>
    </View>
  );
}

/**
 * The weather as one big number on the place's own photo, with the year (or the trip) as a coloured line under it to slide along
 * (Oliver, 28 Dec 2026: "I prefer the slidey line"). Next to no words: the photo and the colours do the work.
 */
export function RibbonScene({ photo, height, radius = 26, pad, badge, kicker, title, big, word, facts, note, items, at, onAt, small }: {
  /** the photo is too small to fill a big screen: shown on part of it, at a size it stays sharp */ small?: boolean;
  photo: Photo | null; height: number; radius?: number; pad?: { left: number; right: number; top: number }; badge?: React.ReactNode;
  kicker?: string; title: string; big: string; word?: string; facts: { v: string; l: string }[]; note?: string;
  items: RibbonItem[]; at: number; onAt: (i: number) => void;
}) {
  const calm = useReduceMotion();
  const [w, setW] = useState(0);
  // where the words are, for the shade behind them
  const [main, setMain] = useState<LayoutRectangle | null>(null);
  const [side, setSide] = useState<LayoutRectangle | null>(null);
  const wide = w >= 620;
  const p = pad ?? { left: wide ? 30 : 20, right: wide ? 30 : 20, top: wide ? 24 : 18 };
  const room = Math.max(0, w - p.left - p.right);
  // half a folded phone: the word goes beside the number, so nothing meets the logo
  const short = height < 430;
  const size = Math.round(Math.max(84, Math.min(wide ? 190 : 124, height * 0.28)));
  // the figures change in place with a small bounce: a fade made them blink out while the finger was moving
  const pop = useSharedValue(1);
  useEffect(() => { if (!calm) { pop.set(0.955); pop.set(withSpring(1, { duration: 380, dampingRatio: 0.55 })); } }, [title, calm, pop]);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: '#1F3A43' }}>
      {photo ? (
        small && wide ? (
          <View style={{ position: 'absolute', top: 0, bottom: 0, end: 0, width: Math.min(w, Math.max(w * 0.5, height * 1.25)), overflow: 'hidden' }}>
            <Pic photo={photo} shade={false} />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: SIDE, experimental_backgroundImage: SIDE } as object]} />
          </View>
        ) : <Pic photo={photo} shade={false} />
      ) : null}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: p.left, right: p.right, bottom: wide ? 16 : 12 }}>
        {photo ? <View pointerEvents="none" style={[{ position: 'absolute', top: -SHADE_UP, bottom: -16, left: -p.left, right: -p.right, backgroundImage: SHADE, experimental_backgroundImage: SHADE } as object]} /> : null}
        <View pointerEvents="none" style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          {/* both pools lie under all the words, or one would grey the other's figures; x is from the left, in Arabic too */}
          {photo ? (
            <View style={[StyleSheet.absoluteFill, { direction: 'ltr' }]}>
              {main ? <View style={{ position: 'absolute', left: main.x, top: main.y, width: main.width, height: main.height }}><WordShade dark={0.48} /></View> : null}
              {side && facts.length ? <View style={{ position: 'absolute', left: side.x, top: side.y, width: side.width, height: side.height }}><WordShade dark={0.46} spread={60} /></View> : null}
            </View>
          ) : null}
          <View style={{ flexShrink: 1 }} onLayout={(e) => setMain(e.nativeEvent.layout)}>
            {kicker ? <Text style={[on, { fontSize: wide ? 18 : 16, fontWeight: '600' }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{kicker}</Text> : null}
            <Text accessibilityRole="header" style={[on, { fontSize: wide ? 32 : 27, lineHeight: wide ? 38 : 32, fontWeight: STRONG, letterSpacing: -0.6 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.15}>{title}</Text>
            <Animated.View style={[{ transformOrigin: 'left bottom' }, short && { flexDirection: 'row', alignItems: 'flex-end', gap: 10 }, bounce]}>
              <Text style={[on, { fontSize: size, lineHeight: size * 1.02, marginBottom: -size * 0.1, fontWeight: HEAVY, letterSpacing: -size * 0.05, marginStart: -size * 0.03 }]} numberOfLines={1} maxFontSizeMultiplier={1}>{big}</Text>
              {word ? <Text style={[on, { fontSize: wide ? 34 : 26, lineHeight: wide ? 40 : 31, fontWeight: HEAVY, letterSpacing: -0.7 }, short && { flexShrink: 1, marginBottom: 2 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.15}>{word}</Text> : null}
            </Animated.View>
          </View>
          <Animated.View onLayout={(e) => setSide(e.nativeEvent.layout)} style={[{ flexDirection: wide ? 'row' : 'column', gap: wide ? 30 : 10, paddingBottom: 4, transformOrigin: 'right bottom' }, bounce]}>
            {facts.map((f) => (
              <View key={f.l} style={{ alignItems: 'flex-end' }}>
                <Text style={[on, { fontSize: wide ? 34 : 25, lineHeight: wide ? 40 : 30, fontWeight: HEAVY, letterSpacing: -0.8 }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{f.v}</Text>
                <Text style={[on, { fontSize: wide ? 17 : 15, fontWeight: '600' }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{f.l}</Text>
              </View>
            ))}
          </Animated.View>
        </View>
        {room && items.length > 1 ? <Ribbon items={items} at={at} onAt={onAt} w={room} /> : null}
        {note ? <Text style={[on, { fontSize: 14, lineHeight: 18, fontWeight: '600', marginTop: 4 }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>{note}</Text> : null}
      </View>
      {badge ? <View style={{ position: 'absolute', left: p.left, top: p.top }}>{badge}</View> : null}
    </View>
  );
}

/** what VoiceOver says for a month or a day */
export const sayRibbon = (name: string, parts: (string | undefined | false)[]) => `${name}: ${parts.filter(Boolean).join(', ')}. ${t('Swipe up or down to change it.')}`;
