import {
  Fraunces_600SemiBold,
  Fraunces_700Bold,
} from '@expo-google-fonts/fraunces';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND } from '../lib/brand';
import { useLanguage, t } from '../lib/i18n';
import { useSideInsetStyle } from '../lib/layout';
import { StayOddsProvider } from '../lib/store';
import { Colors, Fonts, useThemeColors } from '../lib/theme';

export default function RootLayout() {
  // Load Fraunces (editorial serif) + Plus Jakarta Sans (geometric UI sans) non-blockingly
  useFonts({
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  // the whole app redraws in the new language when it changes
  const lang = useLanguage();
  const { isDark } = useThemeColors();

  return (
    <SafeAreaProvider>
      <StayOddsProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <RootStack key={lang} />
      </StayOddsProvider>
    </SafeAreaProvider>
  );
}

// The Uncharted Itinerary's pages (videos, deals) in the channel's orange
const UNCHARTED_HEADER = {
  headerStyle: { backgroundColor: Colors.uncharted },
  headerTintColor: '#FFFFFF',
  headerTitleStyle: { fontWeight: '700' as const, color: '#FFFFFF', fontFamily: Fonts.sansBold },
};

function RootStack() {
  // Pushed screens (hotel breakdown, award lists) keep their content clear of the iPhone Duo rail.
  const sidePadding = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  const { colors } = useThemeColors();
  // Android draws edge to edge: keep pushed screens (hotel pages, award lists) above the navigation bar
  const bottomPad = process.env.EXPO_OS === 'android' ? { paddingBottom: insets.bottom } : null;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bgWhite },
        headerTintColor: colors.accent,
        headerTitleStyle: { fontWeight: '700', color: colors.inkPrimary, fontFamily: Fonts.sansBold },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bgCanvas, ...sidePadding, ...bottomPad },
      }}
    >
      {/* The tabs pad their own screens, so the system tab bar / rail itself stays at the edge. */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: { backgroundColor: colors.bgCanvas } }} />
      <Stack.Screen name="awards" options={{ title: t('Award Lists'), headerBackTitle: 'Back' }} />
      {/* iPhone / folded phone shortcuts (Watch, Deals, Holiday dates) */}
      <Stack.Screen
        name="videos"
        options={{
          title: t('Episodes & Shorts'),
          headerBackTitle: 'Back',
          ...UNCHARTED_HEADER,
          animation: 'none',
          contentStyle: { backgroundColor: Colors.uncharted, ...sidePadding, ...bottomPad },
        }}
      />
      <Stack.Screen
        name="offers"
        options={{
          title: t('Deals'),
          headerBackTitle: 'Back',
          ...UNCHARTED_HEADER,
          animation: 'none',
          contentStyle: { backgroundColor: Colors.uncharted, ...sidePadding, ...bottomPad },
        }}
      />
      <Stack.Screen name="holiday-dates" options={{ title: t('Holiday Dates'), headerBackTitle: 'Back', animation: 'none' }} />
      <Stack.Screen
        name="hotel/[id]"
        options={{
          title: `${BRAND.name} Breakdown`,
          headerBackTitle: 'Back',
          contentStyle: { backgroundColor: colors.sand, ...sidePadding, ...bottomPad },
        }}
      />
    </Stack>
  );
}
