import { router, Stack } from 'expo-router';
import React from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lookForNewHotels } from '../lib/api';
import { t } from '../lib/i18n';
import { closestHotels } from '../lib/closestHotels';
import { useSideInsetStyle } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { LaptopHotel } from './LaptopTop';
import { BigButton } from './SimplePages';
import { SuggestMissing } from './SuggestMissing';

/**
 * A link to a hotel that is not in the app (taken out, renamed, or added to the website since this phone last fetched
 * its list). It used to open the first hotel of the list instead, which looked like the link was for that one.
 * The nearest names come first, so an old link still gets someone to the right place.
 */
export function HotelNotFound({ asked, hotels }: { asked: string; hotels: Hotel[] }) {
  const { isDark, colors } = useThemeColors();
  const { bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // the page turns into the hotel by itself when the newer list has it
  React.useEffect(() => lookForNewHotels(), [asked]);
  const near = React.useMemo(() => closestHotels(asked, hotels, (h) => computeStayOdds(h).greatStayOdds ?? 0), [asked, hotels]);
  // side by side on a wide iPad, else one under another (never tall slices); either way they fill the screen
  const wide = width >= 1000 && width > height;
  const side = useSideInsetStyle();
  const tall = Math.max(180, wide ? height - bottom - 300 : (height - bottom - 330) / 3);
  return (
    <ScrollView style={[{ flex: 1, backgroundColor: colors.sand }, side]} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingBottom: bottom + 24, gap: 14 }}>
      <Stack.Screen options={{ title: '', headerStyle: { backgroundColor: colors.sand }, headerTintColor: isDark ? '#F5EFE6' : undefined, headerShadowVisible: false }} />
      <View style={{ gap: 3 }}>
        <Text style={{ color: isDark ? '#F5F2EC' : '#0F2B33', fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.7 }}>{t("We can't find that hotel")}</Text>
        <Text style={{ color: isDark ? '#D8D2C8' : '#4A443C', fontSize: 18, lineHeight: 24 }}>{t('Is it one of these?')}</Text>
      </View>
      <View style={wide ? { flexDirection: 'row', gap: 14 } : { gap: 14 }}>
        {near.map((h) => (
          <View key={h.id} style={[{ height: tall }, wide ? { flex: 1 } : null]}>
            <LaptopHotel h={h} onPress={() => router.replace({ pathname: '/hotel/[id]', params: { id: h.id } })} />
          </View>
        ))}
      </View>
      <SuggestMissing name={asked.replace(/-/g, ' ')} />
      <BigButton icon="search" title={t('Find a hotel')} onPress={() => router.replace('/explore')} />
    </ScrollView>
  );
}
