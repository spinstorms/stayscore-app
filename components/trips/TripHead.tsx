import React from 'react';
import { ScorePlate } from '../GapChip';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { QuickLink } from '../FullPage';
import { BoxIn } from '../Motion';
import { Image } from '../SafeImage';
import { LogoLine, topBox, topRoom } from '../PhotoTop';
import { useThemeColors } from '../../lib/theme';
import { FlightsRound } from '../SimplePageBar';
import { SmoothShade } from '../SmoothShade';
const pill = { minHeight: 32, justifyContent: 'center', backgroundColor: 'rgba(20,17,15,0.6)', borderRadius: 999, paddingHorizontal: 12 } as const;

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
  const white = { color: '#FFFFFF' } as const, { colors, isDark } = useThemeColors();
  return (
    <View style={{ paddingTop: topRoom(top), paddingLeft: left, paddingRight: right }}>
      <LogoLine
        top={top}
        left={left}
        right={right}
        lead={onBack ? (
          <Pressable onPress={onBack} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Back')} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#2B2521' : '#FFFFFF', opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name="chevron-back" size={22} color={colors.inkPrimary} />
          </Pressable>
        ) : undefined}
        actions={Platform.OS === 'android' ? <FlightsRound tab page="trips" /> : undefined}
      />
    <BoxIn style={{ ...topBox, minHeight, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 13, justifyContent: 'flex-end', backgroundColor: '#C2410C' }}>
      {photo ? <Image source={photo} placeholder={placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : null}
      <SmoothShade stops={[[0, 0.12], [0.3, 0], [0.5, 0.12], [1, 0.95]]} />
      {onCover ? <Pressable style={StyleSheet.absoluteFill} onPress={() => { lightImpact(); onCover(); }} accessibilityRole="button" accessibilityLabel={`${name}. ${t('Open the trip cover')}`} /> : null}
        {quick || demo ? (
          <View pointerEvents="box-none" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6, marginBottom: 'auto' }}>
            {/* a neat pill, the twin of Demo trip: the soft blur that was here looked like a smudge on a clear sky */}
            {quick ? <View style={[pill, { paddingLeft: 6 }]}><QuickLink page="trips" onPhoto /></View> : null}
            {/* always says so: "Is that my trip?" (Oliver's friend, 26 Dec 2026) */}
            {demo ? <View style={pill}><Text style={[white, { fontSize: 15, fontWeight: '700' }]} maxFontSizeMultiplier={1.3}>{t('Demo trip')}</Text></View> : null}
          </View>
        ) : null}
      <View pointerEvents="box-none" style={{ gap: 2, marginTop: 12 }}>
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
    </BoxIn>
    </View>
  );
}
