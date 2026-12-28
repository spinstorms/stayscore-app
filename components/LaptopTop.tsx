import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { floatBox } from '../lib/floatBox';
import type { Laptop } from '../lib/laptop';
import { HOME_TINY } from '../lib/homePhotos';
import { useLocalPriceRange } from '../lib/localPriceRange';
import { facePhoto } from '../lib/photoSharp';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { computeStayOdds } from '../lib/scoring';
import { Ionicons } from '../lib/SystemIcon';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { ScorePlate } from './GapChip';
import { Choice } from './SimpleHome';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';

type Size = { w: number; h: number };

/** The top half of a page while the phone is half folded like a laptop (lib/laptop.ts). Put it after the page's scroll view. */
export function LaptopTop({ lap: { probe, measure, ...lap }, bg = '#1E1B18', children }: { lap: Laptop; bg?: string; children: React.ReactNode | ((s: Size) => React.ReactNode) }) {
  if (!lap.on) return null;
  return (
    <>
      <View ref={probe} collapsable={false} pointerEvents="none" onLayout={measure} style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }} />
      {/* kept, out of sight, while the keyboard is up: a film or a map does not start again */}
      <View pointerEvents={lap.typing ? 'none' : 'auto'} accessibilityElementsHidden={lap.typing} importantForAccessibility={lap.typing ? 'no-hide-descendants' : 'auto'} style={{ position: 'absolute', top: lap.top, left: lap.left, width: lap.width, height: lap.height, backgroundColor: bg, opacity: lap.typing ? 0 : 1, ...floatBox }}>
        {typeof children === 'function' ? children({ w: lap.width, h: lap.height }) : children}
      </View>
    </>
  );
}

/** One big photo for the top half: with words and a tap, with words alone, or (no title) the photo alone. */
export function LaptopPhoto({ title, sub = '', onPress, ...p }: Partial<React.ComponentProps<typeof Choice>>) {
  if (title && onPress) return <Choice big title={title} sub={sub} photo={p.photo} onPress={onPress} {...p} />;
  const small = typeof p.tiny === 'string' ? { uri: p.tiny } : p.tiny;
  const photo = <Image source={p.photo} placeholder={small} placeholderContentFit="cover" style={{ flex: 1 }} contentFit="cover" cachePolicy="memory-disk" accessible={false} />;
  if (!title) return photo;
  return (
    <View style={{ flex: 1 }}>
      {photo}
      <SmoothShade stops={[[0, 0], [0.45, 0], [1, 0.85]]} />
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 18, gap: 3 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.7 }} maxFontSizeMultiplier={1.4} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 23, fontWeight: '600' }} maxFontSizeMultiplier={1.4} numberOfLines={2}>{sub}</Text> : null}
      </View>
    </View>
  );
}

/** One hotel over the whole top half: its logo, name, place and price, and the score. */
export function LaptopHotel({ h, line, score, onPress }: { h: Hotel; /** in place of the town and price */ line?: string; /** in place of our own score */ score?: React.ReactNode; onPress?: () => void }) {
  const price = useLocalPriceRange();
  const o = computeStayOdds(h).greatStayOdds;
  const p = facePhoto(h);
  return (
    <Choice
      key={h.id}
      big
      title={h.name}
      sub={line ?? [h.location || h.country, price(h.priceRange)].filter(Boolean).join(' · ')}
      score={score ?? (o != null ? <ScorePlate value={Math.round(o)} size={34} logoFor={h} /> : null)}
      photo={p.source}
      tiny={p.placeholder}
      backup={p.placeholder}
      logo={<BrandPlate brand={h.brand} hotelId={h.id} height={26} maxWidth={140} />}
      onPress={onPress ?? (() => router.push({ pathname: '/hotel/[id]', params: { id: h.id } }))}
    />
  );
}

/** The guests' own score on a photo: green, with the people (a list ordered by guests). `plain`: a critics' figure. */
export function GuestPill({ value, plain }: { value: string; plain?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 5, backgroundColor: plain ? 'rgba(255,255,255,0.97)' : '#0F7A5C' }}>
      {plain ? null : <Ionicons name="people" size={20} color="#FFFFFF" />}
      <Text style={{ color: plain ? '#1B1A17' : '#FFFFFF', fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6 }} maxFontSizeMultiplier={1.15}>{value}</Text>
    </View>
  );
}

/** A place's own photo over the whole top half (assets/images/regions), for a page with no photo of its own. */
export function LaptopPlace({ k, ...p }: { k: string } & Pick<Partial<React.ComponentProps<typeof Choice>>, 'title' | 'sub' | 'badge' | 'onPress'>) {
  return <LaptopPhoto key={k} photo={REGIONAL_PHOTO_ASSETS[k]} tiny={HOME_TINY[k]} {...p} />;
}
