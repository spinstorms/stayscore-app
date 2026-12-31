import { router } from 'expo-router';
import React, { createContext, useContext, useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useAdaptiveLayout } from '../lib/layout';
import { routes } from '../lib/nav';
import { countSimpleOpen, hideMore, setSimplePages, useMoreInside, type SimplePageKey } from '../lib/simpleHome';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { watchBelongs } from '../lib/watchPlaces';
import { Text } from '../lib/TText';
import { PressableBounce } from './Motion';

const ORANGE = '#E8501A';

/** a full page opened for one thing only (a flight, a date): its Quick view button closes that one */
export const SimpleAgain = createContext<(() => void) | null>(null);
/** true while something of the page's own lies over it (a flight's page, Add a flight): its tour waits, or it lit up a spot on whatever was on top */
export const PageCovered = createContext(false);

/** The red YouTube button; `play` plays one film instead of opening them all. */
export function WatchPill({ play }: { play?: () => void }) {
  return (
    <PressableBounce
      scaleTo={0.94}
      onPress={() => {
        lightImpact();
        if (play) play();
        else router.push(routes.watch() as never);
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('Watch our YouTube hotel reviews')}
      style={st.watch}
    >
      <Ionicons name="logo-youtube" size={16} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{t('Watch')}</Text>
    </PressableBounce>
  );
}

/**
 * Android: a small round plane beside Watch. iPhone and iPad have it in the header with the four squares. On a tab of an open
 * foldable or a tablet the plane is in the side bar, so Insights takes this place (Oliver, 27 Dec 2026).
 */
export function FlightsRound({ tab, page }: { /** on a tab, where the side bar is */ tab?: boolean; page?: string }) {
  const { colors, isDark } = useThemeColors();
  const { isSplitScreen } = useAdaptiveLayout();
  if (Platform.OS === 'ios') return null;
  // the side bar stays on screen over every page, with Flights in it (Oliver, 28 Dec 2026: "We don't need it on other pages")
  if (!tab && isSplitScreen) return null;
  // Flights has its own place in the menu, folded and open, so a tab's header shows Insights
  const insights = tab;
  if (insights && page === 'insights') return null;
  return (
    <PressableBounce
      scaleTo={0.92}
      onPress={() => {
        lightImpact();
        if (insights) router.navigate(routes.insights() as never);
        else router.push('/flights' as never);
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={t(insights ? 'Insights' : 'Flights')}
      style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#E4D6C6' }}
    >
      <Ionicons name={insights ? 'stats-chart' : 'airplane'} size={insights ? 17 : 19} color={colors.inkPrimary} />
    </PressableBounce>
  );
}

/** On top of a full page: back to its simple version, and Watch. */
export function FullPageBar({ page, style, noWatch }: { page: SimplePageKey; /** Watch is in the page's own header */ noWatch?: boolean; style?: React.ComponentProps<typeof View>['style'] }) {
  const { colors, isDark } = useThemeColors();
  const line = isDark ? '#FF8B5E' : ORANGE;
  const again = useContext(SimpleAgain);
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, style]}>
      <PressableBounce
        scaleTo={0.95}
        style={[st.back, { borderColor: line }]}
        onPress={() => {
          lightImpact();
          again?.();
          setSimplePages([page], true);
        }}
        hitSlop={6}
        accessibilityRole="button"
      >
        <Ionicons name="chevron-back" size={16} color={line} />
        <Text style={[st.backText, { color: colors.inkPrimary }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>{t('Quick view')}</Text>
      </PressableBounce>
      {noWatch ? null : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><FlightsRound tab page={page} />{watchBelongs(page) ? <WatchPill /> : null}</View>}
    </View>
  );
}

/** "Get the full experience", with a small reminder over it now and again. */
export function FullButton({ page, label, solid, fill }: { /** as wide as the buttons it stands with */ fill?: boolean; page: SimplePageKey; label?: string; /** over a map: with a ground of its own */ solid?: boolean }) {
  const { colors, isDark } = useThemeColors();
  const line = isDark ? '#FF8B5E' : ORANGE;
  const remind = useMoreInside();
  useEffect(countSimpleOpen, []);
  const open = () => {
    lightImpact();
    setSimplePages([page], false);
  };
  return (
    <View style={{ alignItems: fill ? 'stretch' : 'center', gap: 8 }}>
      {remind && !label ? (
        <View style={st.more} accessibilityRole="alert">
          <PressableBounce scaleTo={0.98} wrapStyle={{ flexShrink: 1 }} onPress={open} accessibilityRole="button">
            <Text style={{ color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{t('There is a lot more in here: maps, prices, weather and scores.')}</Text>
          </PressableBounce>
          <PressableBounce onPress={() => { lightImpact(); hideMore(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')}>
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </PressableBounce>
        </View>
      ) : null}
      <PressableBounce scaleTo={0.95} style={[st.full, fill ? { height: undefined, minHeight: 54, borderRadius: 27, justifyContent: 'center' } : null, { borderColor: line }, solid ? { backgroundColor: isDark ? '#1F1B18' : '#FFFDFA' } : null]} onPress={open} accessibilityRole="button" accessibilityLabel={label ?? t('Get the full experience')}>
        <Ionicons name="sparkles" size={17} color={line} />
        <Text style={{ fontSize: 16, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{label ?? t('Get the full experience')}</Text>
      </PressableBounce>
    </View>
  );
}

const st = StyleSheet.create({
  watch: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 13, borderRadius: 999, backgroundColor: '#DC2626' },
  full: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 20, borderRadius: 23, borderWidth: 1.5 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 12, maxWidth: 460, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: '#0F6A61' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingLeft: 9, paddingRight: 14, borderRadius: 18, borderWidth: 1.5 },
  backText: { fontSize: 15, fontWeight: '800' },
});
