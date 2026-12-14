import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveActivitySwitch } from '../components/LiveActivitySwitch';
import { DemoControls } from '../components/DemoControls';
import { AITestCard } from '../components/AITestCard';
import { openFeedback, openSuggestHotel } from '../components/SupportModals';
import { GUIDE_URL, openWelcomeTour, openWhatsNew } from '../components/WelcomeTour';
import { openExternalUrl } from '../lib/api';
import { setAppearance, useAppearanceMode, type AppearanceMode } from '../lib/appearance';
import { setUserCurrency, useUserCurrency } from '../lib/deviceCurrency';
import { lightImpact } from '../lib/haptics';
import { HOME_ZONES, homeZoneLabel, setHomeTimeZone, useHomeTimeZone } from '../lib/homeTime';
import { LANGUAGES, setLanguage, t, useLanguage, type Lang } from '../lib/i18n';
import { setPrivacyFoldEnabled, usePrivacyFold } from '../lib/privacyFold';
import { appVersion, openStoreReviewPage } from '../lib/storeReview';
import { phoneUsesFahrenheit, setTempChoice, getTempChoice, useTempUnit, type TempChoice } from '../lib/temperature';
import { TRIP_CURRENCIES, type TripCurrencyCode } from '../lib/tripExport';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';

/**
 * Settings: everything you can change, in one place (Oliver 14 Dec 2026: "there's so much stuff going on... put it all
 * in one place"). Opened from the gear at the top of Home. Each option still works where it lived before (the trip
 * planner's currency and home time menus), and both places change the same saved choice.
 */
export default function SettingsScreen() {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const look = useAppearanceMode();
  const lang = useLanguage();
  const unit = useTempUnit();
  const [tempChoice, setTempChoiceState] = useState<TempChoice>(getTempChoice());
  const currency = useUserCurrency();
  const homeZone = useHomeTimeZone();
  const fold = usePrivacyFold();
  const [open, setOpen] = useState<'lang' | 'cur' | 'zone' | null>(null);

  const card = { backgroundColor: isDark ? '#221D19' : '#FFFFFF', borderColor: isDark ? '#3A3029' : '#EADCCB' };
  const line = isDark ? '#3A3029' : '#EFE3D5';
  const toggle = (k: 'lang' | 'cur' | 'zone') => {
    lightImpact();
    setOpen((o) => (o === k ? null : k));
  };

  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <View style={{ gap: 8 }}>
      <Text style={[st.section, { color: colors.inkMuted }]}>{title.toUpperCase()}</Text>
      <View style={[st.card, card]}>{children}</View>
    </View>
  );
  const Icon = ({ name, tint }: { name: keyof typeof Ionicons.glyphMap; tint: string }) => (
    <View style={[st.icon, { backgroundColor: tint }]}>
      <Ionicons name={name} size={17} color="#FFFFFF" />
    </View>
  );
  const Row = (p: { icon: keyof typeof Ionicons.glyphMap; tint: string; title: string; value?: string; sub?: string; onPress?: () => void; right?: React.ReactNode; first?: boolean; chevron?: 'down' | 'up' | 'open' | 'right' }) => (
    <Pressable
      onPress={p.onPress}
      disabled={!p.onPress}
      accessibilityRole={p.onPress ? 'button' : undefined}
      accessibilityLabel={p.value ? `${p.title}, ${p.value}` : p.title}
      style={({ pressed }) => [st.row, !p.first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line }, pressed && { opacity: 0.6 }]}
    >
      <Icon name={p.icon} tint={p.tint} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.title, { color: colors.inkPrimary }]} numberOfLines={1}>{p.title}</Text>
        {p.sub ? <Text style={[st.sub, { color: colors.inkMuted }]}>{p.sub}</Text> : null}
      </View>
      {p.value ? <Text style={[st.value, { color: colors.inkMuted }]} numberOfLines={1}>{p.value}</Text> : null}
      {p.right}
      {p.chevron ? (
        <Ionicons
          name={p.chevron === 'open' ? 'open-outline' : p.chevron === 'down' ? 'chevron-down' : p.chevron === 'up' ? 'chevron-up' : 'chevron-forward'}
          size={16}
          color={colors.inkMuted}
        />
      ) : null}
    </Pressable>
  );
  // a row of choices, like iOS' segmented control, sized for thumbs
  const Choices = <T extends string>({ items, value, onPick }: { items: { k: T; label: string; icon?: keyof typeof Ionicons.glyphMap }[]; value: T; onPick: (k: T) => void }) => (
    <View style={st.choices}>
      {items.map((o) => {
        const on = o.k === value;
        return (
          <Pressable
            key={o.k}
            onPress={() => {
              lightImpact();
              onPick(o.k);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[st.choice, { borderColor: on ? '#E8501A' : line, backgroundColor: on ? (isDark ? '#3A2418' : '#FFF1E8') : 'transparent' }]}
          >
            {o.icon ? <Ionicons name={o.icon} size={15} color={on ? '#E8501A' : colors.inkSecondary} /> : null}
            <Text style={[st.choiceText, { color: on ? '#E8501A' : colors.inkPrimary }]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  const List = <T extends string>({ items, value, onPick }: { items: { k: T; label: string }[]; value: T; onPick: (k: T) => void }) => (
    <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 6 }}>
      {items.map((o) => {
        const on = o.k === value;
        return (
          <Pressable
            key={o.k}
            onPress={() => {
              lightImpact();
              onPick(o.k);
              setOpen(null);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[st.listRow, { borderColor: on ? '#E8501A' : line, backgroundColor: on ? (isDark ? '#3A2418' : '#FFF1E8') : 'transparent' }]}
          >
            <Text style={[st.listText, { color: colors.inkPrimary }, on && { fontWeight: '800' }]} numberOfLines={1}>{o.label}</Text>
            {on ? <Ionicons name="checkmark" size={17} color="#E8501A" /> : null}
          </Pressable>
        );
      })}
    </View>
  );

  const langName = LANGUAGES.find((l) => l.code === lang)?.name ?? 'English';
  const curLabel = TRIP_CURRENCIES.find((c) => c.code === currency)?.label ?? currency;
  const phoneUnit = phoneUsesFahrenheit() ? '°F' : '°C';
  const foldable = Boolean(fold.hinge);

  return (
    <>
      <Stack.Screen options={{ title: t('Settings'), headerShown: true, headerLargeTitle: false, headerBackTitle: t('Back'), headerTintColor: colors.inkPrimary, headerStyle: { backgroundColor: colors.sand }, headerShadowVisible: false, contentStyle: { backgroundColor: colors.sand } }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.sand }}
        contentContainerStyle={{ padding: 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingBottom: insets.bottom + 40, gap: 22, maxWidth: 720, width: '100%', alignSelf: 'center' }}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Section title={t('Look and language')}>
          <Row first icon="contrast" tint="#6B5BD6" title={t('Appearance')} />
          <Choices<AppearanceMode>
            value={look}
            onPick={(m) => setAppearance(m)}
            items={[
              { k: 'system', label: t('Automatic'), icon: 'contrast-outline' },
              { k: 'light', label: t('Light'), icon: 'sunny' },
              { k: 'dark', label: t('Dark'), icon: 'moon' },
              { k: 'midnight', label: t('Midnight'), icon: 'moon-outline' },
              { k: 'sunset', label: t('Sunset'), icon: 'partly-sunny-outline' },
            ]}
          />
          <Row icon="language" tint="#2E86DE" title={t('Language')} value={langName} onPress={() => toggle('lang')} chevron={open === 'lang' ? 'up' : 'down'} />
          {open === 'lang' ? <List<Lang> value={lang} onPick={(l) => setLanguage(l)} items={LANGUAGES.map((l) => ({ k: l.code as Lang, label: l.name }))} /> : null}
        </Section>

        <Section title={t('Units')}>
          <Row
            first
            icon="thermometer"
            tint="#F2A33A"
            title={t('Temperature')}
            sub={tempChoice === 'auto' ? t('Follows your phone ({0})', { 0: phoneUnit }) : undefined}
            value={`°${unit}`}
          />
          <Choices<TempChoice>
            value={tempChoice}
            onPick={(k) => {
              setTempChoice(k);
              setTempChoiceState(k);
            }}
            items={[
              { k: 'auto', label: t('Automatic') },
              { k: 'C', label: t('Celsius') },
              { k: 'F', label: t('Fahrenheit') },
            ]}
          />
          <Row icon="cash" tint="#1E9E6A" title={t('Currency')} sub={t('Prices across the app')} value={curLabel} onPress={() => toggle('cur')} chevron={open === 'cur' ? 'up' : 'down'} />
          {open === 'cur' ? <List<TripCurrencyCode> value={currency} onPick={(c) => setUserCurrency(c)} items={TRIP_CURRENCIES.map((c) => ({ k: c.code, label: c.label }))} /> : null}
          <Row icon="time" tint="#0B3B5C" title={t('Home time zone')} sub={t('For flight times back home')} value={homeZoneLabel(homeZone)} onPress={() => toggle('zone')} chevron={open === 'zone' ? 'up' : 'down'} />
          {open === 'zone' ? <List<string> value={homeZone} onPick={(z) => void setHomeTimeZone(z)} items={HOME_ZONES.map((z) => ({ k: z.zone, label: z.label }))} /> : null}
        </Section>

        <Section title={t('Trips and flights')}>
          <View style={{ padding: 12, gap: 10 }}>
            <LiveActivitySwitch />
          </View>
        </Section>

        {/* moved here from Home (Oliver 14 Dec: Home was too busy) */}
        <Section title={t('Demo and new features')}>
          <View style={{ padding: 12, gap: 10 }}>
            <DemoControls />
          </View>
        </Section>

        <Section title={t('AI on this device')}>
          <View style={{ padding: 12, gap: 10 }}>
            <AITestCard />
          </View>
        </Section>

        {foldable || Platform.OS === 'android' ? (
          <Section title={t('Privacy')}>
            <Row
              first
              icon="eye-off"
              tint="#7A6A5C"
              title={t('Privacy fold')}
              sub={t('Hides prices and booking references while a foldable is only partly open')}
              right={
                <Switch
                  value={fold.enabled}
                  onValueChange={(v) => {
                    lightImpact();
                    setPrivacyFoldEnabled(v);
                  }}
                  trackColor={{ true: '#E8501A', false: undefined }}
                  accessibilityLabel={t('Privacy fold')}
                />
              }
            />
          </Section>
        ) : null}

        <Section title={t('Help')}>
          <Row first icon="book" tint="#E8501A" title={t('StayOdds guide')} onPress={() => void openExternalUrl(GUIDE_URL)} chevron="open" />
          <Row
            icon="sparkles"
            tint="#C2410C"
            title={t("What's new")}
            onPress={() => {
              router.back();
              setTimeout(openWhatsNew, 350);
            }}
            chevron="right"
          />
          <Row
            icon="play-circle"
            tint="#6B5BD6"
            title={t('Welcome tour')}
            onPress={() => {
              router.back();
              setTimeout(openWelcomeTour, 350);
            }}
            chevron="right"
          />
          <Row
            icon="add-circle"
            tint="#0F766E"
            title={t('Suggest a hotel')}
            onPress={() => {
              router.back();
              setTimeout(openSuggestHotel, 350);
            }}
            chevron="right"
          />
          <Row
            icon="chatbubble-ellipses"
            tint="#E8501A"
            title={t('Feedback and ideas')}
            onPress={() => {
              router.back();
              setTimeout(openFeedback, 350);
            }}
            chevron="right"
          />
          <Row icon="star" tint="#F2A33A" title={t('Rate StayOdds')} sub={Platform.OS === 'android' ? t('Opens Google Play') : t('Opens the App Store')} onPress={() => void openStoreReviewPage()} chevron="open" />
          <Row icon="mail" tint="#2E86DE" title={t('Contact us')} onPress={() => void openExternalUrl('mailto:hello@uncharteditinerary.com?subject=StayOdds')} chevron="open" />
        </Section>

        <Text style={[st.foot, { color: colors.inkMuted }]}>{`StayOdds ${appVersion()}`}</Text>
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  section: { fontSize: 12, fontWeight: '800', letterSpacing: 1, marginLeft: 4 },
  card: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 54 },
  icon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 13, marginTop: 2, lineHeight: 17 },
  value: { fontSize: 15, fontWeight: '600', maxWidth: 170 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingBottom: 14 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, minHeight: 38 },
  choiceText: { fontSize: 14, fontWeight: '700' },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44 },
  listText: { fontSize: 15, flex: 1 },
  foot: { textAlign: 'center', fontSize: 13 },
});
