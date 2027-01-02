import React, { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { PAGE } from '../../lib/palette';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { BoxIn, PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { SmoothShade } from '../SmoothShade';

/**
 * The parts every flight page is made of (Oliver chose the set on 2 Jan 2027): a big number on a block of one meaning's colour, and a photo with a few
 * words. `flights` is teal and weather yellow by day and by night alike; `plain` is a white box, and at night a box a step lighter than the page.
 */
export type Tone = 'flights' | 'sun' | 'plain' | 'glass';
export const toneOf = (tone: Tone, dark: boolean, onSheet?: boolean) => tone === 'flights' ? { bg: '#0B6E73', ink: '#FFFFFF', soft: '#FFFFFF' } : tone === 'sun' ? { bg: '#F9C74F', ink: '#0F2B33', soft: '#0F2B33' }
  : tone === 'glass' ? { bg: 'rgba(255,255,255,0.16)', ink: '#FFFFFF', soft: '#FFFFFF' }
  : dark ? { bg: onSheet ? '#3A342F' : PAGE.dark.box, ink: PAGE.dark.ink, soft: PAGE.dark.soft } : { bg: PAGE.light.box, ink: PAGE.light.ink, soft: PAGE.light.soft };

export function NumberBlock({ n, word, tone = 'plain', big, icon, grow = 1, onSheet, onPress, style }: { n: string; word: string; tone?: Tone; /** the one big thing on the page */ big?: boolean; icon?: React.ComponentProps<typeof Ionicons>['name']; grow?: number; /** it lies on a box, not on the page */ onSheet?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const { isDark } = useThemeColors(), c = toneOf(tone, isDark, onSheet), [room, setRoom] = useState(0);
  // the longest word whole, a little smaller where it must: "nonsto / p" (Oliver's folded Duo, 2 Jan 2027)
  const longest = Math.max(...word.split(/\s+/).map((x) => x.length)), size = room ? Math.max(11, Math.min(15, Math.floor((room / (longest * 0.6)) * 2) / 2)) : 15;
  return (
    <BoxIn style={{ flexGrow: grow, flexShrink: 1, flexBasis: 0, minWidth: 0 }}>
    <PressableBounce disabled={!onPress} scaleTo={0.97} wrapStyle={{ flexGrow: 1 }} onPress={() => { lightImpact(); onPress?.(); }} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={`${n}, ${word}`}
      style={[{ flexGrow: 1, minHeight: big ? 92 : 78, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 11, justifyContent: 'flex-end', backgroundColor: c.bg }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))}>
        {icon ? <Ionicons name={icon} size={big ? 28 : 22} color={c.ink} /> : null}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55} style={{ flexShrink: 1, fontSize: big ? 36 : 27, lineHeight: big ? 41 : 32, fontWeight: '900', letterSpacing: -0.9, color: c.ink }} maxFontSizeMultiplier={1.15}>{n}</Text>
      </View>
      <Text numberOfLines={3} style={{ fontSize: size, lineHeight: size + 4, fontWeight: '700', color: c.soft }} maxFontSizeMultiplier={size < 15 ? 1 : 1.2}>{word}</Text>
    </PressableBounce>
    </BoxIn>
  );
}

export function PhotoTile({ photo, name, sub, height = 96, onPress, style, children, label }: { /** drawn in place of a picture */ children?: React.ReactNode; photo?: unknown; name: string; sub?: string; height?: number; onPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  return (
    <BoxIn style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }, style]}>
    <PressableBounce disabled={!onPress} scaleTo={0.97} wrapStyle={{ flexGrow: 1 }} onPress={() => { lightImpact(); onPress?.(); }} accessibilityRole={onPress ? 'button' : 'image'} accessibilityLabel={label ?? [name, sub].filter(Boolean).join(', ')}
      style={{ flexGrow: 1, minHeight: height, borderRadius: 20, overflow: 'hidden', justifyContent: 'flex-end', paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#14506B' }}>
      {children ?? (photo ? <Image source={photo as never} style={StyleSheet.absoluteFill} contentFit="cover" /> : null)}
      <SmoothShade stops={[[0, 0], [0.3, 0.05], [0.8, 0.72], [1, 0.82]]} />
      <Text numberOfLines={/\s/.test(name) ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 19, fontWeight: '800' }} maxFontSizeMultiplier={1.15}>{name}</Text>
      {sub ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: '#FFFFFF', fontSize: 14, lineHeight: 18, fontWeight: '700' }} maxFontSizeMultiplier={1.15}>{sub}</Text> : null}
    </PressableBounce>
    </BoxIn>
  );
}
