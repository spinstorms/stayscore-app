/**
 * Small things shared by the full Watch, Deals, Holidays, Brands, Awards, Everything and Settings pages, beside the parts
 * every full page has (components/FullPage.tsx).
 */
import { Stack } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { t } from '../lib/i18n';
import { useAdaptiveLayout, useSideInsetStyle } from '../lib/layout';
import { useSafeAreaInsets } from '../lib/safeArea';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text, TextInput } from '../lib/TText';
import { Group } from './FullPage';
import { PressableBounce } from './Motion';

const IOS = Platform.OS === 'ios';

/** links in the page's own words */
export const useTeal = () => (useThemeColors().isDark ? '#FF8B5E' : '#C2410C');
/** orange that reads on the page and on the cards */
export const useDeepOrange = () => (useThemeColors().isDark ? '#FF8B5E' : '#C2410C');

/** The header's colours for a full page opened over the tabs: the same sand as the page. Title and buttons: FullTop. */
export function FullFrame() {
  const { colors, isDark } = useThemeColors();
  const side = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  return (
    <Stack.Screen
      options={{
        headerShown: true,
        headerTransparent: false,
        headerBackTitle: t('Back'),
        headerBackButtonDisplayMode: 'minimal',
        headerStyle: { backgroundColor: colors.sand },
        headerShadowVisible: false,
        headerTintColor: isDark ? '#FFFFFF' : colors.inkPrimary,
        contentStyle: { backgroundColor: colors.sand, ...side, ...(IOS ? null : { paddingBottom: insets.bottom }) },
      }}
    />
  );
}

/** The width the page really has (the side bar of a foldable is not part of it). */
export function useRoom(): [number, (e: LayoutChangeEvent) => void] {
  const { width } = useAdaptiveLayout();
  const side = useSideInsetStyle();
  const [w, setW] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const n = Math.round(e.nativeEvent.layout.width);
    if (n > 0) setW(n);
  }, []);
  return [w || width - side.paddingLeft - side.paddingRight, onLayout];
}

export function SearchField({ value, onChange, placeholder, autoFocus, label }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean; label?: string }) {
  const { colors, isDark } = useThemeColors();
  return (
    <View style={[st.search, { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#EADDCD' }]}>
      <Ionicons name="search" size={20} color={colors.inkSecondary} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.inkSecondary}
        accessibilityLabel={label ?? placeholder}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        maxFontSizeMultiplier={1.4}
        style={{ flex: 1, minHeight: 50, paddingVertical: 8, color: colors.inkPrimary, fontSize: 17, fontWeight: '500' }}
      />
      {value ? (
        <PressableBounce onPress={() => onChange('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Clear search')}>
          <Ionicons name="close-circle" size={22} color={colors.inkSecondary} />
        </PressableBounce>
      ) : null}
    </View>
  );
}

/** Lines in one card on a phone, or shared out over cards side by side where there is room. */
export function GroupColumns({ cols, children }: { cols: number; children: React.ReactNode }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  if (!rows.length) return null;
  const n = Math.min(cols, rows.length);
  if (n < 2) return <Group>{rows}</Group>;
  const each = Math.ceil(rows.length / n);
  return (
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ flex: 1, minWidth: 0 }}>{rows.slice(i * each, (i + 1) * each).length ? <Group>{rows.slice(i * each, (i + 1) * each)}</Group> : null}</View>
      ))}
    </View>
  );
}

export function Heading({ title, sub }: { title: string; sub?: string }) {
  const { colors } = useThemeColors();
  return (
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={{ fontSize: 21, lineHeight: 27, fontWeight: '800', letterSpacing: -0.3, color: colors.inkPrimary }}>{title}</Text>
      {sub ? <Text style={{ fontSize: 15, lineHeight: 21, color: colors.inkSecondary }}>{sub}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 26, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, minHeight: 50 },
});
