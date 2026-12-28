import React, { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { Ionicons } from '../lib/SystemIcon';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { ScorePlate } from './GapChip';
import { PressableBounce } from './Motion';
import { Private } from './Private';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
type Photo = React.ComponentProps<typeof Image>['source'];

/**
 * Home's photo card (Oliver, 28 Dec 2026, on Rate Scout and Packing: "more in line with the rest rather than that box and
 * then a thing with the packing information"): the photo fills it, the hotel's logo on top, one big number, one button. The
 * whole card is one button; the rest is behind it.
 */
export function HomePhotoCard({ hotel, photo, icon, label, score, title, line, lineIcon, big, bigNote, bigIcon, secret, busy, button, onPress, grow, a11y }: {
  hotel: Hotel;
  photo: { source: Photo; placeholder?: Photo };
  /** what the card is, in the dark pill */
  icon: Icon;
  label: string;
  score?: number | null;
  title: string;
  line?: string;
  lineIcon?: Icon;
  /** the one big number, and the word under it */
  big?: string;
  bigNote?: string;
  /** in place of the number, when there is nothing left to count */
  bigIcon?: Icon;
  /** a price: hidden while a folding phone is partly closed */
  secret?: boolean;
  busy?: boolean;
  button: string;
  onPress: () => void;
  /** as tall as the room it is given */
  grow?: boolean;
  a11y: string;
}) {
  const [w, setW] = useState(0);
  const small = w > 0 && w < 340;
  // 75.000.000 needs less size than £475, so the name beside it keeps its room
  const size = !big ? 0 : big.length <= 7 ? 40 : big.length <= 10 ? 32 : 25;
  return (
    <PressableBounce
      scaleTo={0.98}
      wrapStyle={grow ? { flexGrow: 1 } : undefined}
      onPress={() => { lightImpact(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={[s.card, grow ? { flexGrow: 1 } : null]}
    >
      {photo.source ? <Image source={photo.source} placeholder={photo.placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <SmoothShade stops={[[0, 0.5], [0.1, 0.12], [0.12, 0.12], [0.8, 1]]} />
      {/* drawn afresh when the width changes: Android keeps the old sizes after folding */}
      <View key={small ? 'small' : 'wide'} style={s.inside} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
        <View style={s.top}>
          <View style={s.marks}>
            <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={20} maxWidth={104} />
            <View style={s.pill}>
              <Ionicons name={icon} size={14} color="#FFFFFF" />
              <Text style={s.pillText} maxFontSizeMultiplier={1.3}>{label}</Text>
            </View>
          </View>
          {score != null ? <ScorePlate value={score} size={20} logoFor={hotel} /> : null}
        </View>
        <View style={{ gap: 12 }}>
          {/* a second fade that starts just above the words, however tall the card: white on a white bed could not be read */}
          <View style={s.under} pointerEvents="none"><SmoothShade stops={[[0, 0], [1, 1]]} /></View>
          <View style={s.row}>
            <View style={s.words}>
              <Text style={[s.title, small ? { fontSize: 20, lineHeight: 25 } : null]} numberOfLines={3} maxFontSizeMultiplier={1.3} accessibilityRole="header">{title}</Text>
              {line ? (
                <View style={s.line}>
                  {lineIcon ? <Ionicons name={lineIcon} size={17} color="#FFFFFF" style={{ marginTop: 2 }} /> : null}
                  <Text style={s.lineText} maxFontSizeMultiplier={1.3}>{line}</Text>
                </View>
              ) : null}
            </View>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : bigIcon ? <Ionicons name={bigIcon} size={44} color="#FFFFFF" /> : big ? (
              <Private onDark align="right" off={!secret}>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: '#FFFFFF', fontSize: size, lineHeight: Math.round(size * 1.12), fontWeight: '900', letterSpacing: -size * 0.03, ...SHADOW, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.2}>{big}</Text>
                  {bigNote ? <Text style={s.lineText} maxFontSizeMultiplier={1.3}>{bigNote}</Text> : null}
                </View>
              </Private>
            ) : null}
          </View>
          <View style={s.button}>
            <Text style={s.buttonText} maxFontSizeMultiplier={1.3}>{button}</Text>
          </View>
        </View>
      </View>
    </PressableBounce>
  );
}

const SHADOW = { textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 };

const s = StyleSheet.create({
  card: { minHeight: 250, borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: '#1D1916' },
  inside: { flexGrow: 1, justifyContent: 'space-between', gap: 26, padding: 16 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  marks: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(20,17,15,0.68)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  pillText: { flexShrink: 1, color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  under: { position: 'absolute', left: -16, right: -16, top: -56, bottom: -16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 14, rowGap: 6 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 150, gap: 3 },
  title: { color: '#FFFFFF', fontSize: 23, lineHeight: 28, fontWeight: '900', letterSpacing: -0.4, ...SHADOW },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  lineText: { flexShrink: 1, color: '#FFFFFF', fontSize: 15.5, lineHeight: 21, fontWeight: '700', ...SHADOW },
  button: { minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 8, backgroundColor: '#E8501A' },
  buttonText: { color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '800', textAlign: 'center' },
});
