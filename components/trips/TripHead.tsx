import React from 'react';
import { ScorePlate } from '../GapChip';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { QuickLink } from '../FullPage';
import { Image } from '../SafeImage';
import { FlightsRound } from '../SimplePageBar';
import { SmoothShade } from '../SmoothShade';
import { WatchRound } from '../WatchHeader';
import { WordShade } from '../WordShade';

/**
 * The top of the full Trips page (Oliver, 27 Dec 2026): the trip's own photo from edge to edge with its name, dates and
 * score. The name with the arrow changes the trip, the photo opens its cover.
 */
export function TripHead({ photo, placeholder, name, meta, odds, demo, quick, minHeight, top, left, right, onSwitch, onCover, onPhoto, onBack }: {
  /** Android: the way back to where the trip was opened from (iPhone has it in the phone's own buttons) */
  onBack?: () => void;
  photo?: React.ComponentProps<typeof Image>['source'];
  placeholder?: React.ComponentProps<typeof Image>['source'];
  name: string;
  /** "10 to 26 Jul 2027 · 5 hotels · 16 nights" */
  meta: string;
  odds: number | null;
  demo: boolean;
  /** Quick view on the photo, where the tabs' own line has no room for it */
  quick: boolean;
  minHeight: number;
  /** the clock and the phone's own round buttons */
  top: number;
  left: number;
  right: number;
  onSwitch: () => void;
  onCover?: () => void;
  /** choose another photo */
  onPhoto?: () => void;
}) {
  const white = { color: '#FFFFFF' } as const;
  return (
    <View style={{ minHeight, paddingTop: top, paddingLeft: left, paddingRight: right, paddingBottom: 14, justifyContent: 'flex-end', backgroundColor: '#123A40', overflow: 'hidden' }}>
      {photo ? <Image source={photo} placeholder={placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : null}
      <SmoothShade stops={[[0, 0.45], [0.35, 0.05], [0.5, 0.2], [1, 1]]} />
      {onCover ? <Pressable style={StyleSheet.absoluteFill} onPress={() => { lightImpact(); onCover(); }} accessibilityRole="button" accessibilityLabel={`${name}. ${t('Open the trip cover')}`} /> : null}
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Back')} style={({ pressed }) => ({ position: 'absolute', top: Math.max(8, top - 48), left, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,17,15,0.55)', opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </Pressable>
      ) : null}
      {Platform.OS === 'android' ? (
        <View style={{ position: 'absolute', top: Math.max(8, top - 48), right, flexDirection: 'row', gap: 10 }}>
          <FlightsRound tab page="trips" />
          <WatchRound size={38} />
        </View>
      ) : null}
      <View pointerEvents="box-none" style={{ gap: 2 }}>
        {quick || demo ? (
          <View pointerEvents="box-none" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 }}>
            {/* white words on a white photo: a soft shade right behind them */}
            {quick ? <View><WordShade dark={0.62} spread={34} /><QuickLink page="trips" onPhoto /></View> : null}
            {/* always says so: "Is that my trip?" (Oliver's friend, 26 Dec 2026) */}
            {demo ? <View style={{ backgroundColor: 'rgba(20,17,15,0.72)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 }}><Text style={[white, { fontSize: 14, fontWeight: '800' }]} maxFontSizeMultiplier={1.3}>{t('Demo trip')}</Text></View> : null}
          </View>
        ) : null}
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <Pressable
            onPress={() => { lightImpact(); onSwitch(); }}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${meta}. ${t('Switch, rename or add trips')}`}
            style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'flex-end', opacity: pressed ? 0.75 : 1 })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text accessibilityRole="header" style={[white, { flexShrink: 1, fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 }]} maxFontSizeMultiplier={1.3}>{name}</Text>
              <Ionicons name="chevron-down" size={21} color="#FFFFFF" />
            </View>
            <Text style={[white, { fontSize: 15, lineHeight: 20, fontWeight: '700' }]} maxFontSizeMultiplier={1.4}>{meta}</Text>
          </Pressable>
          <View pointerEvents="box-none" style={{ alignItems: 'flex-end', gap: 4 }}>
          {onPhoto ? (
            <Pressable onPress={() => { lightImpact(); onPhoto(); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Change photo')} style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,17,15,0.55)', opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="image" size={19} color="#FFFFFF" />
            </Pressable>
          ) : null}
          {odds != null ? <ScorePlate value={odds} size={26} /> : null}
          </View>
        </View>
      </View>
    </View>
  );
}
