import { Stack, router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { startWalk } from '../components/HomeWalk';
import { PressableBounce } from '../components/Motion';
import { Image } from '../components/SafeImage';
import { FullButton, FullPageBar } from '../components/SimplePageBar';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { Ionicons } from '../lib/SystemIcon';
import { AILogoRow } from '../components/AILogos';
import { ORANGE, SettingsGroup, SettingsItem, useSettingsPalette } from '../components/SettingsList';
import { widgetMakerAvailable } from '../components/WidgetMakerScreen';
import { useSafeAreaInsets } from '../lib/safeArea';
import { openFeedback, openSuggestHotel } from '../components/SupportModals';
import { GUIDE_URL, openWhatsNew } from '../components/WelcomeTour';
import { openExternalUrl } from '../lib/api';
import { setAnimationsOff, useAnimationsOff, usePhoneReducesMotion } from '../lib/reduceMotion';
import { setAppearance, useAppearanceMode, type AppearanceMode } from '../lib/appearance';
import { setUserCurrency, useUserCurrency } from '../lib/deviceCurrency';
import { lightImpact } from '../lib/haptics';
import { HOME_ZONES, homeZoneLabel, setHomeTimeZone, useHomeTimeZone } from '../lib/homeTime';
import { LANGUAGES, setLanguage, t, useLanguage, type Lang } from '../lib/i18n';
import { canChangeIcon } from '../lib/appIcon';
import { setPrivacyFoldEnabled, usePrivacyFold } from '../lib/privacyFold';
import { appVersion, openStoreReviewPage } from '../lib/storeReview';
import { phoneUsesFahrenheit, setTempChoice, getTempChoice, useTempUnit, type TempChoice } from '../lib/temperature';
import { TRIP_CURRENCIES, type TripCurrencyCode } from '../lib/tripExport';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { setSimplePages, SIMPLE_PAGES, useSimpleViews, type SimplePageKey } from '../lib/simpleHome';

const LOOK_PHOTO = REGIONAL_PHOTO_ASSETS.greece;

/**
 * Settings: everything you can change, in one place (Oliver 14 Dec 2026: "there's so much stuff going on... put it all
 * in one place"). Opened from the gear at the top of Home. Each option still works where it lived before (the trip
 * planner's currency and home time menus), and both places change the same saved choice.
 * 15 Dec 2026 redo (Oliver, from Tripsy): looks like the phone's own Settings (Apple on iPhone, Material 3 on Android),
 * with Connect your AI at the top. The bigger panels (Lock Screen, on-device AI, demo) moved to their own pages.
 */
export default function SettingsScreen() {
  const { isDark } = useThemeColors();
  const c = useSettingsPalette();
  const insets = useSafeAreaInsets();
  const look = useAppearanceMode();
  const animationsOff = useAnimationsOff();
  const phoneStill = usePhoneReducesMotion();
  const lang = useLanguage();
  useTempUnit();
  const [tempChoice, setTempChoiceState] = useState<TempChoice>(getTempChoice());
  const currency = useUserCurrency();
  const homeZone = useHomeTimeZone();
  const fold = usePrivacyFold();
  const views = useSimpleViews();
  // Settings itself is not one of the pages its own switch changes
  const PAGES = SIMPLE_PAGES.filter((k) => k !== 'settings');
  const simpleOn = PAGES.filter((k) => views?.[k] !== 'full');
  const pageNames: Record<SimplePageKey, string> = { home: t('Home'), trips: t('Trips'), explore: t('Explore'), flights: t('Flights'), watch: t('Watch'), deals: t('Deals'), holidays: t('Holiday dates'), brands: t('Brands and awards'), roadtrip: t('Road trip'), features: t('What StayOdds can do'), compare: t('Compare'), insights: t('Insights'), settings: t('Settings') };
  const simpleSwitch = (name: string, on: boolean, pages: readonly SimplePageKey[]) => (
    <Switch
      value={on}
      onValueChange={(v) => {
        lightImpact();
        setSimplePages(pages, v);
      }}
      trackColor={{ true: Platform.OS === 'ios' ? '#34C759' : '#A33A0F', false: undefined }}
      accessibilityLabel={name}
    />
  );
  const [open, setOpen] = useState<'pages' | 'look' | 'temp' | 'lang' | 'cur' | 'zone' | null>(null);
  const toggle = (k: NonNullable<typeof open>) => {
    lightImpact();
    setOpen((o) => (o === k ? null : k));
  };
  const pick = <T,>(fn: (v: T) => void) => (v: T) => {
    lightImpact();
    fn(v);
    setOpen(null);
  };
  const back = (fn: () => void) => () => {
    router.back();
    setTimeout(fn, 350);
  };
  const more = (p: 'trips' | 'flights' | 'ai' | 'demo') => () => router.push({ pathname: '/settings-more', params: { p } } as never);

  const LOOKS: { k: AppearanceMode; label: string }[] = [
    { k: 'system', label: t('Automatic') },
    { k: 'light', label: t('Light') },
    { k: 'dark', label: t('Dark') },
    { k: 'midnight', label: t('Midnight') },
    { k: 'sunset', label: t('Sunset') },
  ];
  const phoneUnit = phoneUsesFahrenheit() ? '°F' : '°C';
  const TEMPS: { k: TempChoice; label: string }[] = [
    { k: 'auto', label: t('Automatic ({0})', { 0: phoneUnit }) },
    { k: 'C', label: t('Celsius') },
    { k: 'F', label: t('Fahrenheit') },
  ];
  const langName = LANGUAGES.find((l) => l.code === lang)?.name ?? 'English';
  const curLabel = TRIP_CURRENCIES.find((x) => x.code === currency)?.label ?? currency;
  const foldable = Boolean(fold.hinge);
  const exp = (k: NonNullable<typeof open>) => (open === k ? 'collapse' : 'expand') as 'collapse' | 'expand';

  const simpleRow = (
    <>
          <SettingsItem
            ion="sparkles-outline"
            md="auto-awesome"
            title={t('Quick view')}
            sub={simpleOn.length === PAGES.length ? t('Fewer things on every page') : simpleOn.length > 4 ? t('{0} of {1} pages', { 0: simpleOn.length, 1: PAGES.length }) : simpleOn.length ? simpleOn.map((k) => pageNames[k]).join(', ') : t('Every page shows everything')}
            right={simpleSwitch(t('Quick view'), simpleOn.length === PAGES.length, PAGES)}
          />
    </>
  );
  const motionRow = (
    <SettingsItem
      ion="film-outline"
      md="animation"
      title={t('Animations')}
      sub={phoneStill ? t("Off in your phone's settings") : t('Cards and photos move as pages open')}
      right={
        <Switch
          value={!animationsOff && !phoneStill}
          disabled={phoneStill}
          onValueChange={(v) => {
            lightImpact();
            setAnimationsOff(!v);
          }}
          trackColor={{ true: Platform.OS === 'ios' ? '#34C759' : '#A33A0F', false: undefined }}
          accessibilityLabel={t('Animations')}
        />
      }
    />
  );
  const langRows = (
    <>
          <SettingsItem ion="language-outline" md="translate" title={t('Language')} value={langName} onPress={() => toggle('lang')} chevron={exp('lang')} />
          {open === 'lang' ? LANGUAGES.map((l) => <SettingsItem key={l.code} option title={l.name} checked={l.code === lang} onPress={() => pick<Lang>(setLanguage)(l.code as Lang)} />) : null}
    </>
  );
  const tempRows = (
    <>
          <SettingsItem ion="thermometer-outline" md="device-thermostat" title={t('Temperature')} value={TEMPS.find((x) => x.k === tempChoice)?.label} onPress={() => toggle('temp')} chevron={exp('temp')} />
          {open === 'temp'
            ? TEMPS.map((o) => (
                <SettingsItem
                  key={o.k}
                  option
                  title={o.label}
                  checked={o.k === tempChoice}
                  onPress={() =>
                    pick<TempChoice>((v) => {
                      setTempChoice(v);
                      setTempChoiceState(v);
                    })(o.k)
                  }
                />
              ))
            : null}
    </>
  );
  const curRows = (
    <>
          <SettingsItem ion="cash-outline" md="payments" title={t('Currency')} value={curLabel} onPress={() => toggle('cur')} chevron={exp('cur')} />
          {open === 'cur' ? TRIP_CURRENCIES.map((x) => <SettingsItem key={x.code} option title={x.label} checked={x.code === currency} onPress={() => pick<TripCurrencyCode>(setUserCurrency)(x.code)} />) : null}
    </>
  );
  const simpleView = views != null && views.settings !== 'full';
  const night = look === 'dark' || look === 'midnight' || look === 'sunset';
  const DAYS: { k: AppearanceMode; label: string; on: boolean }[] = [
    { k: 'system', label: t('Automatic'), on: look === 'system' },
    { k: 'light', label: t('Day'), on: look === 'light' },
    { k: 'dark', label: t('Night'), on: night },
  ];
  // the settings people change, and one button to all of them (Oliver, 27 Dec 2026)
  const simplePage = (
    <>
      <View style={{ gap: 10 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: c.label }} maxFontSizeMultiplier={1.4} accessibilityRole="header">{t('Day and night')}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
          {DAYS.map((o) => (
            <PressableBounce key={o.k} scaleTo={0.96} wrapStyle={{ flex: 1 }} onPress={() => { lightImpact(); if (!o.on) setAppearance(o.k); }} accessibilityRole="radio" accessibilityState={{ checked: o.on }} accessibilityLabel={o.label} style={{ gap: 8 }}>
              <View style={[st.look, { borderColor: o.on ? ORANGE : 'transparent' }]}>
                <Image source={LOOK_PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" />
                {o.k === 'light' ? null : <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,14,40,0.74)' }, o.k === 'system' ? { left: '50%' } : null]} />}
                {o.k === 'light' ? null : <Ionicons name="moon" size={20} color="#FFFFFF" style={{ position: 'absolute', top: 10, right: 10 }} />}
                {o.k === 'dark' ? null : <Ionicons name="sunny" size={22} color="#FFFFFF" style={{ position: 'absolute', top: 10, left: 10 }} />}
              </View>
              <Text style={{ textAlign: 'center', fontSize: 16, fontWeight: o.on ? '800' : '600', color: c.label }} maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit>{o.label}</Text>
            </PressableBounce>
          ))}
        </View>
        {look === 'system' ? <Text style={{ fontSize: 15, lineHeight: 20, color: c.secondary }} maxFontSizeMultiplier={1.4}>{t('Changes with your phone, light by day and dark at night.')}</Text> : null}
      </View>
      <SettingsGroup title={t('General')}>
        {simpleRow}
        {motionRow}
        {langRows}
        {tempRows}
        {curRows}
      </SettingsGroup>
      <SettingsGroup title={t('Help')}>
        <SettingsItem ion="sparkles-outline" md="auto-awesome" title={t('Quick tour')} sub={t('The best of StayOdds in six short steps')} onPress={startWalk} chevron="right" />
        <SettingsItem ion="grid-outline" md="apps" title={t('Everything StayOdds can do')} onPress={() => router.push('/features' as never)} chevron="right" />
        <SettingsItem ion="chatbubble-ellipses-outline" md="chat-bubble-outline" title={t('Feedback and ideas')} onPress={back(openFeedback)} chevron="right" />
      </SettingsGroup>
      <FullButton page="settings" label={t('All settings')} />
    </>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: t('Settings'),
          headerShown: true,
          // never a large title: with the red Watch button in the header it froze the iPad for good (27 Dec 2026, every time)
          headerLargeTitle: false,
          headerBackTitle: t('Back'),
          headerTintColor: Platform.OS === 'ios' ? ORANGE : c.label,
          headerStyle: { backgroundColor: c.bg },
          headerLargeStyle: { backgroundColor: c.bg },
          headerTitleStyle: { color: c.label },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingTop: 8, paddingBottom: insets.bottom + 40, gap: Platform.OS === 'ios' ? 30 : 24, maxWidth: 720, width: '100%', alignSelf: 'center' }}
      >
        {views == null ? null : simpleView ? simplePage : (
        <>
        <FullPageBar page="settings" noWatch />
        {/* Connect your AI: StayOdds inside ChatGPT, Claude and the rest (Oliver 15 Dec: "easy to connect them and find out what they do") */}
        <PressableBounce scaleTo={0.97}
          onPress={() => router.push('/connect-ai' as never)}
          accessibilityRole="button"
          accessibilityLabel={t('Connect your AI')}
          android_ripple={{ color: c.pressed }}
          style={({ pressed }) => [st.hero, { backgroundColor: c.cell, borderRadius: Platform.OS === 'ios' ? 26 : 28 }, pressed && Platform.OS === 'ios' && { backgroundColor: c.pressed }]}
        >
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={[st.heroTitle, { color: c.label }]}>{t('Connect your AI')}</Text>
            <Text style={[st.heroBody, { color: c.secondary }]}>{t('Ask ChatGPT, Claude and other assistants about any StayOdds hotel: scores, prices and what guests say.')}</Text>
            <AILogoRow size={30} style={{ marginTop: 10 }} />
            <Text style={[st.heroLink, { color: isDark ? '#FF7A45' : ORANGE }]}>{t('Set it up in a minute')}</Text>
          </View>
        </PressableBounce>

        <SettingsGroup title={t('General')}>
          {/* one switch for every page, and one for each under it (Oliver, 27 Dec 2026) */}
          {simpleRow}
          <SettingsItem ion="options-outline" md="tune" title={t('Choose by page')} onPress={() => toggle('pages')} chevron={exp('pages')} />
          {open === 'pages' ? PAGES.map((k) => <SettingsItem key={k} option title={pageNames[k]} right={simpleSwitch(pageNames[k], simpleOn.includes(k), [k])} />) : null}
          <SettingsItem ion="contrast-outline" md="contrast" title={t('Appearance')} value={LOOKS.find((l) => l.k === look)?.label} onPress={() => toggle('look')} chevron={exp('look')} />
          {open === 'look' ? LOOKS.map((o) => <SettingsItem key={o.k} option title={o.label} checked={o.k === look} onPress={() => pick<AppearanceMode>(setAppearance)(o.k)} />) : null}
          {motionRow}
          {canChangeIcon ? <SettingsItem ion="key-outline" md="key" title={t('App icon')} onPress={() => router.push('/settings-more?p=icon' as never)} chevron="right" /> : null}
          {langRows}
        </SettingsGroup>

        <SettingsGroup title={t('Units')}>
          {tempRows}
          {curRows}
          <SettingsItem ion="time-outline" md="schedule" title={t('Home time zone')} sub={t('For flight times back home')} value={homeZoneLabel(homeZone)} onPress={() => toggle('zone')} chevron={exp('zone')} />
          {open === 'zone' ? HOME_ZONES.map((z) => <SettingsItem key={z.zone} option title={z.label} checked={z.zone === homeZone} onPress={() => pick<string>((v) => void setHomeTimeZone(v))(z.zone)} />) : null}
        </SettingsGroup>

        <SettingsGroup title={t('Trips and flights')}>
          <SettingsItem
            ion="phone-portrait-outline"
            md="smartphone"
            title={Platform.OS === 'ios' ? t('Lock Screen and Dynamic Island') : t('Trip countdown')}
            sub={t('Flight and check-in countdowns, hotel loyalty status')}
            onPress={more('trips')}
            chevron="right"
          />
          <SettingsItem ion="airplane-outline" md="flight" title={t('Check my flights')} sub={t('Something looks wrong? Ask the airline’s data again')} onPress={more('flights')} chevron="right" />
          {foldable || Platform.OS === 'android' ? (
            <SettingsItem
              ion="eye-off-outline"
              md="visibility-off"
              title={t('Privacy fold')}
              sub={t('Hides prices and booking references while a foldable is only partly open')}
              right={
                <Switch
                  value={fold.enabled}
                  onValueChange={(v) => {
                    lightImpact();
                    setPrivacyFoldEnabled(v);
                  }}
                  trackColor={{ true: Platform.OS === 'ios' ? '#34C759' : '#A33A0F', false: undefined }}
                  accessibilityLabel={t('Privacy fold')}
                />
              }
            />
          ) : null}
        </SettingsGroup>

        <SettingsGroup title={t('AI')}>
          {widgetMakerAvailable() ? (
            <SettingsItem ion="color-wand-outline" md="widgets" title={t('Make a widget')} sub={t('Say what you want on your Home Screen')} onPress={() => router.push('/widget-maker' as never)} chevron="right" />
          ) : null}
          <SettingsItem ion="map-outline" md="route" title={t('Plan it like Uncharted Itinerary')} sub={t('A route from hotels we stayed in and filmed')} onPress={() => router.push('/plan-like-oliver' as never)} chevron="right" />
          <SettingsItem ion="game-controller-outline" md="sports-esports" title={t('Higher or Lower')} sub={t('Guess which hotel scores higher')} onPress={() => router.push('/higher-lower' as never)} chevron="right" />
          <SettingsItem ion="sparkles-outline" md="auto-awesome" title={t('Connect your AI')} sub={t('ChatGPT, Claude, Gemini and more')} onPress={() => router.push('/connect-ai' as never)} chevron="right" />
          <SettingsItem
            ion="hardware-chip-outline"
            md="memory"
            title={t('AI on this phone')}
            sub={Platform.OS === 'ios' ? t('Apple Intelligence: free and private') : t('Gemini Nano: free and private')}
            onPress={more('ai')}
            chevron="right"
          />
        </SettingsGroup>

        <SettingsGroup title={t('Help centre')}>
          <SettingsItem ion="grid-outline" md="apps" title={t('Everything StayOdds can do')} sub={t('Every feature, one tap away')} onPress={() => router.push('/features' as never)} chevron="right" />
          <SettingsItem ion="book-outline" md="menu-book" title={t('StayOdds guide')} onPress={() => void openExternalUrl(GUIDE_URL)} chevron="open" />
          <SettingsItem ion="sparkles-outline" md="new-releases" title={t("What's new")} onPress={back(openWhatsNew)} chevron="right" />
          <SettingsItem ion="play-circle-outline" md="play-circle-outline" title={t('Quick tour')} onPress={startWalk} chevron="right" />
          <SettingsItem ion="flask-outline" md="science" title={t('Demo and try-outs')} onPress={more('demo')} chevron="right" />
          <SettingsItem ion="add-circle-outline" md="add-circle-outline" title={t('Suggest a hotel')} onPress={back(openSuggestHotel)} chevron="right" />
          <SettingsItem ion="chatbubble-ellipses-outline" md="chat-bubble-outline" title={t('Feedback and ideas')} onPress={back(openFeedback)} chevron="right" />
          <SettingsItem ion="star-outline" md="star-outline" title={t('Rate StayOdds')} onPress={() => void openStoreReviewPage()} chevron="open" />
          <SettingsItem ion="mail-outline" md="mail-outline" title={t('Contact us')} onPress={() => void openExternalUrl('mailto:hello@uncharteditinerary.com?subject=StayOdds')} chevron="open" />
        </SettingsGroup>

        <SettingsGroup title={t('About')}>
          <SettingsItem ion="globe-outline" md="public" title={t('StayOdds website')} onPress={() => void openExternalUrl('https://stayodds.com/')} chevron="open" />
          <SettingsItem ion="document-text-outline" md="description" title={t('Terms of use')} onPress={() => void openExternalUrl('https://stayodds.com/terms/')} chevron="open" />
          <SettingsItem ion="hand-left-outline" md="privacy-tip" title={t('Privacy policy')} onPress={() => void openExternalUrl('https://stayodds.com/privacy/')} chevron="open" />
        </SettingsGroup>

        </>
        )}
        <Text style={[st.foot, { color: c.secondary }]}>{`StayOdds ${appVersion()}`}</Text>
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  look: { height: 104, borderRadius: 20, overflow: 'hidden', borderWidth: 3 },
  hero: { flexDirection: 'row', padding: 20, overflow: 'hidden' },
  heroTitle: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  heroBody: { fontSize: 16, lineHeight: 21 },
  heroLink: { fontSize: 17, fontWeight: '600', marginTop: 12 },
  foot: { textAlign: 'center', fontSize: 13 },
});
