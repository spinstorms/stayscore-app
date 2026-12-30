import { GLOBE } from '../components/SimpleHome';
import { HOME_TINY } from '../lib/homePhotos';
import { LaptopPhoto, LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { usePageInsets } from '../lib/layout';
import { AppIconPicker } from '../components/AppIconPicker';
import { AITestCard } from '../components/AITestCard';
import { ColourPalette } from '../components/ColourPalette';
import { CheckFlights } from '../components/flights/CheckFlights';
import { DataSaving } from '../components/DataSaving';
import { DemoControls } from '../components/DemoControls';
import { LoyaltyRows } from '../components/Loyalty';
import { LiveActivitySwitch } from '../components/LiveActivitySwitch';
import { ORANGE, useSettingsPalette } from '../components/SettingsList';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';

/** the photo over the top half of a phone folded like a laptop */
const PHOTO: Record<string, string> = { ai: 'singapore', demo: 'italy', icon: 'maldives', colours: 'morocco' };

/**
 * The bigger Settings panels on their own pages (15 Dec 2026 Settings redo), so the main list stays a plain list like
 * the phone's own Settings: Lock Screen countdowns, hotel and airline loyalty, the on-device AI check, and the demo try-outs.
 */
export default function SettingsMoreScreen() {
  const { p } = useLocalSearchParams<{ p?: string }>();
  const c = useSettingsPalette();
  const { isDark } = useThemeColors();
  const insets = usePageInsets();
  const IOS = Platform.OS === 'ios';
  const IPAD = IOS && (Platform as { isPad?: boolean }).isPad === true;
  const lap = useLaptop();
  const page: { title: string; intro: string; body: React.ReactNode; /** draws its own card */ bare?: boolean } =
    p === 'ai'
      ? { title: IPAD ? t('AI on this iPad') : t('AI on this phone'), intro: IPAD ? t('Ask StayOdds runs on your iPad with Apple Intelligence: free, private and with no internet needed.') : IOS ? t('Ask StayOdds runs on your iPhone with Apple Intelligence: free, private and with no internet needed.') : t('Ask StayOdds runs on your phone with Gemini Nano: free and private.'), body: <AITestCard />, bare: true }
      : p === 'data'
        ? { title: t('Data saving'), intro: '', body: <DataSaving />, bare: true }
      : p === 'demo'
        ? { title: t('Demo and try-outs'), intro: t('See the newest features with a sample trip, without changing your own.'), body: <DemoControls />, bare: true }
        : p === 'flights'
        ? { title: t('Check my flights'), intro: t('If a time or a gate looks wrong, check it here. Nothing in your trip changes unless you say so.'), body: <CheckFlights /> }
        : p === 'icon'
        ? { title: t('App icon'), intro: t('Pick the StayOdds icon you like best for your Home Screen.'), body: <AppIconPicker /> }
        : p === 'colours'
        ? { title: t('Our logos and colours'), intro: t('What each logo and colour means. Tap a colour to copy its code.'), body: <ColourPalette isDark={isDark} /> }
        : p === 'loyalty'
        ? { title: t('Hotel and airline loyalty'), intro: t('Your status and membership numbers, kept on this device and shown on your Wallet passes.'), body: <LoyaltyRows /> }
        : { title: IOS ? t('Lock Screen') : t('Trip countdown'), intro: '', body: <LiveActivitySwitch photo={!lap.on} />, bare: true };
  return (
    <>
      <Stack.Screen
        options={{
          title: page.title,
          headerShown: true,
          headerLargeTitle: false,
          // (a pushed page's native large title didn't draw: the page draws its own, Apple size)
          headerTitle: IOS ? '' : undefined,
          headerTransparent: false,
          headerBackTitle: t('Settings'),
          headerTintColor: ORANGE,
          headerStyle: { backgroundColor: c.bg },
          headerLargeStyle: { backgroundColor: c.bg },
          headerTitleStyle: { color: c.label },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      />
      <ScrollView keyboardShouldPersistTaps="handled"
        style={[{ flex: 1, backgroundColor: c.bg }, lap.body]}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingBottom: insets.bottom + 40, gap: 16, maxWidth: 720, width: '100%', alignSelf: 'center' }}
      >
        {IOS ? <Text style={{ fontSize: 34, fontWeight: '700', letterSpacing: 0.4, color: c.label, marginHorizontal: 4, marginBottom: -6 }}>{page.title}</Text> : null}
        {page.intro ? <Text style={{ fontSize: 17, lineHeight: 23, color: c.secondary, marginHorizontal: 4 }}>{page.intro}</Text> : null}
        {page.bare ? page.body : <View style={{ backgroundColor: c.cell, borderRadius: IOS ? 26 : 28, padding: 12, gap: 10 }}>{page.body}</View>}
      </ScrollView>
      <LaptopTop lap={lap}>{p === 'flights' ? <LaptopPhoto photo={GLOBE} tiny={HOME_TINY.globe} /> : <LaptopPlace k={PHOTO[p ?? ''] ?? 'japan'} />}</LaptopTop>
    </>
  );
}
