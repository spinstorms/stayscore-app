import { LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Stack, router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Switch } from '../components/Switch';
import { startFlightWalk, startFullWalk, startWalk } from '../components/HomeWalk';
import { PressableBounce } from '../components/Motion';
import { Image } from '../components/SafeImage';
import { FullButton } from '../components/SimplePageBar';
import { useSaving } from '../lib/dataSaving';
import { FullTop, Group, LineRow } from '../components/FullPage';
import { LoyaltyRow, loyaltyWords, useLoyaltySheets } from '../components/Loyalty';
import { FullFrame, SearchField, useRoom } from '../components/SmallPageParts';
import { noWatchHeader } from '../components/WatchHeader';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { Ionicons } from '../lib/SystemIcon';
import { ORANGE, SettingsGroup, SettingsItem, useSettingsPalette } from '../components/SettingsList';
import { widgetMakerAvailable, WATCH_READY } from '../components/WidgetMakerScreen';
import { usePageInsets } from '../lib/layout';
import { openFeedback, openSuggestHotel } from '../components/SupportModals';
import { GUIDE_URL, openWhatsNew } from '../components/WelcomeTour';
import { openExternalUrl } from '../lib/api';
import { setAnimationsOff, useAnimationsOff, usePhoneReducesMotion } from '../lib/reduceMotion';
import { setAppearance, useAppearanceMode, type AppearanceMode } from '../lib/appearance';
import { setUserCurrency, useUserCurrency } from '../lib/deviceCurrency';
import { lightImpact } from '../lib/haptics';
import { HOME_ZONES, homeZoneLabel, setHomeTimeZone, useHomeTimeZone } from '../lib/homeTime';
import { keepLtr, LANGUAGES, setLanguage, t, useLanguage, type Lang } from '../lib/i18n';
import { canChangeIcon } from '../lib/appIcon';
import { setPrivacyFoldEnabled, usePrivacyFold } from '../lib/privacyFold';
import { appVersion, openStoreReviewPage } from '../lib/storeReview';
import { phoneUsesFahrenheit, setTempChoice, getTempChoice, useTempUnit, type TempChoice } from '../lib/temperature';
import { TRIP_CURRENCIES, type TripCurrencyCode } from '../lib/tripExport';
import { Text } from '../lib/TText';
import { SupportSheet } from '../components/SupportSheet';
import { SyncShareModal } from '../components/SyncShareModal';
import { useTips } from '../lib/support';
import { useThemeColors } from '../lib/theme';
import { setMainUse, useMainUse, type MainUse } from '../lib/mainUse';
import { setSimplePages, SIMPLE_PAGES, useSimpleViews, type SimplePageKey } from '../lib/simpleHome';

const IOS = Platform.OS === 'ios';
const IPAD = IOS && (Platform as { isPad?: boolean }).isPad === true;
type Icon = React.ComponentProps<typeof LineRow>['icon'];
type OpenKey = 'use' | 'pages' | 'look' | 'temp' | 'lang' | 'cur' | 'zone';
/** one setting: its line, and the words the search finds it by */
type Leaf = { id: string; words: string; row: React.ReactNode };

const LOOK_PHOTO = REGIONAL_PHOTO_ASSETS.greece;

/**
 * Settings: everything you can change, in one place (Oliver 14 Dec 2026: "there's so much stuff going on... put it all
 * in one place"). Opened from the gear at the top of Home. Each option still works where it lived before (the trip
 * planner's currency and home time menus), and both places change the same saved choice.
 * 15 Dec 2026 redo (Oliver, from Tripsy): looks like the phone's own Settings (Apple on iPhone, Material 3 on Android),
 * with Connect your AI at the top. The bigger panels (Lock Screen, on-device AI, demo) moved to their own pages.
 * 27 Dec 2026 (the calmer full pages): fewer lines, each holding its own, what is chosen on the right, and a search on top.
 */
export default function SettingsScreen() {
  const lap = useLaptop();
  const { isDark } = useThemeColors();
  const c = useSettingsPalette();
  const insets = usePageInsets();
  const look = useAppearanceMode();
  const animationsOff = useAnimationsOff();
  const phoneStill = usePhoneReducesMotion();
  const lessData = useSaving('data');
  const lessStorage = useSaving('storage');
  const savingOn = lessData || lessStorage;
  const lang = useLanguage();
  useTempUnit();
  const [tempChoice, setTempChoiceState] = useState<TempChoice>(getTempChoice());
  const currency = useUserCurrency();
  const homeZone = useHomeTimeZone();
  const fold = usePrivacyFold();
  const views = useSimpleViews();
  const mainUse = useMainUse() ?? 'both';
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
  // two levels: a line that holds others (folder) and one with choices (open), so choosing a language keeps its folder open
  const [open, setOpen] = useState<OpenKey | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [room, onRoom] = useRoom();
  const toggle = (k: OpenKey) => {
    lightImpact();
    setOpen((o) => (o === k ? null : k));
  };
  const pick = <T,>(fn: (v: T) => void) => (v: T) => {
    lightImpact();
    fn(v);
    setOpen(null);
  };
  const back = (fn: () => void) => () => {
    // these sheets live on Home. Going one page back was not enough where Settings was opened from a hotel page or
    // the side bar: the sheet then never showed (found 28 Dec 2026)
    router.dismissTo('/' as never);
    setTimeout(fn, 450);
  };
  const more = (p: 'data' | 'trips' | 'flights' | 'ai' | 'demo') => () => router.push({ pathname: '/settings-more', params: { p } } as never);

  const LOOKS: { k: AppearanceMode; label: string }[] = [
    { k: 'system', label: t('Automatic') },
    { k: 'light', label: t('Light') },
    { k: 'dark', label: t('Dark') },
    { k: 'midnight', label: t('Midnight') },
    { k: 'sunset', label: t('Sunset') },
  ];
  const phoneUnit = keepLtr(phoneUsesFahrenheit() ? '°F' : '°C');
  const TEMPS: { k: TempChoice; label: string }[] = [
    { k: 'auto', label: t('Automatic ({0})', { 0: phoneUnit }) },
    { k: 'C', label: t('Celsius') },
    { k: 'F', label: t('Fahrenheit') },
  ];
  const langName = LANGUAGES.find((l) => l.code === lang)?.name ?? 'English';
  const curLabel = TRIP_CURRENCIES.find((x) => x.code === currency)?.label ?? currency;
  const foldable = Boolean(fold.hinge);
  const exp = (k: OpenKey) => (open === k ? 'collapse' : 'expand') as 'collapse' | 'expand';

  const USES: { k: MainUse; label: string }[] = [
    { k: 'flights', label: t('Flights') },
    { k: 'hotels', label: t('Hotels') },
    { k: 'both', label: t('Both') },
  ];
  const useRows = (
    <>
          <SettingsItem ion="heart-outline" md="favorite-border" title={t('What you use most')} value={USES.find((o) => o.k === mainUse)?.label} onPress={() => toggle('use')} chevron={exp('use')} />
          {open === 'use' ? USES.map((o) => <SettingsItem key={o.k} option title={o.label} checked={o.k === mainUse} onPress={() => pick<MainUse>(setMainUse)(o.k)} />) : null}
    </>
  );
  // where the trips are kept, and the button that deletes them from our server (1 Jan 2027)
  const [syncing, setSyncing] = useState(false);
  const syncSheet = <SyncShareModal visible={syncing} onClose={() => setSyncing(false)} trip={null} />;
  const openSync = () => { lightImpact(); setSyncing(true); };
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
  // hidden until the App Store or Google Play lists the tips (lib/support.ts)
  const tips = useTips();
  const [tipping, setTipping] = useState(false);
  const tipSheet = tips.length ? <SupportSheet visible={tipping} tips={tips} onClose={() => setTipping(false)} /> : null;
  const openTips = () => { lightImpact(); setTipping(true); };
  const simplePage = (
    <>
      <View style={{ gap: 10 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: c.label }} maxFontSizeMultiplier={1.4} accessibilityRole="header">{t('Day and night')}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
          {DAYS.map((o) => (
            <PressableBounce key={o.k} scaleTo={0.96} wrapStyle={{ flex: 1 }} onPress={() => { lightImpact(); if (!o.on) setAppearance(o.k); }} accessibilityRole="radio" accessibilityState={{ checked: o.on }} accessibilityLabel={o.label} style={{ gap: 8 }}>
              <View style={st.look}>
                <Image source={LOOK_PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" />
                {o.k === 'light' ? null : <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,14,40,0.74)' }, o.k === 'system' ? { left: '50%' } : null]} />}
                {o.k === 'light' ? null : <Ionicons name="moon" size={20} color="#FFFFFF" style={{ position: 'absolute', top: 10, right: 10 }} />}
                {o.k === 'dark' ? null : <Ionicons name="sunny" size={22} color="#FFFFFF" style={{ position: 'absolute', top: 10, left: 10 }} />}
                {/* over the photo: a clear border on the others cut their corners straight and set them in from the edge */}
                {o.on ? <View style={[StyleSheet.absoluteFill, { borderRadius: 20, borderWidth: 3, borderColor: ORANGE }]} /> : null}
              </View>
              <Text style={{ textAlign: 'center', fontSize: 16, fontWeight: o.on ? '800' : '600', color: c.label }} maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit>{o.label}</Text>
            </PressableBounce>
          ))}
        </View>
        {look === 'system' ? <Text style={{ fontSize: 15, lineHeight: 20, color: c.secondary }} maxFontSizeMultiplier={1.4}>{t('Changes with your phone, light by day and dark at night.')}</Text> : null}
      </View>
      <SettingsGroup title={t('General')}>
        {useRows}
        {simpleRow}
        {motionRow}
        <SettingsItem ion="cellular-outline" md="data-saver-on" title={t('Data saving')} sub={(IOS ? t('Use less data and storage') : t('Use less data'))} value={savingOn ? t('On') : undefined} onPress={more('data')} chevron="right" />
        <SettingsItem ion="sync-outline" md="sync" title={t('Sync my devices')} sub={t('Your copy on our server')} onPress={openSync} chevron="right" />
        {langRows}
        {tempRows}
        {curRows}
        {widgetMakerAvailable() ? <SettingsItem ion="color-wand-outline" md="widgets" title={t('Make a widget')} sub={t(WATCH_READY ? 'For your Home Screen and Apple Watch' : 'Say what you want on your Home Screen')} onPress={() => router.push('/widget-maker' as never)} chevron="right" /> : null}
      </SettingsGroup>
      <SettingsGroup title={t('Help')}>
        <SettingsItem ion="sparkles-outline" md="auto-awesome" title={t('Quick tour')} sub={t('The best of StayOdds in six short steps')} onPress={startWalk} chevron="right" />
        <SettingsItem ion="grid-outline" md="apps" title={t('Everything StayOdds can do')} onPress={() => router.push('/features' as never)} chevron="right" />
        <SettingsItem ion="chatbubble-ellipses-outline" md="chat-bubble-outline" title={t('Feedback and ideas')} onPress={back(openFeedback)} chevron="right" />
        {tips.length ? <SettingsItem ion="heart-outline" md="favorite-border" title={t('Support StayOdds')} sub={t('Leave a tip')} onPress={openTips} chevron="right" /> : null}
      </SettingsGroup>
      <FullButton page="settings" label={t('All settings')} />
    </>
  );

  /* ---- the full page: a few lines, each with its own under it, and a search over all of them ---- */
  const { openLoyalty, loyaltySheets } = useLoyaltySheets();
  const track = { true: IOS ? '#34C759' : '#A33A0F', false: undefined };
  const go = (to: string) => () => router.push(to as never);
  const tick = <Ionicons name="checkmark" size={22} color={isDark ? '#FF8B5E' : '#C2410C'} />;
  const choices = <V extends string>(k: OpenKey, icon: Icon, title: string, sub: string | undefined, value: string | undefined, list: { k: V; label: string }[], on: V, choose: (v: V) => void) => (
    <View>
      <LineRow icon={icon} title={title} sub={sub} value={value} chevron={open === k ? 'up' : 'down'} onPress={() => toggle(k)} />
      {open === k ? (
        <Inside>{list.map((o) => <LineRow key={o.k} title={o.label} selected={o.k === on} end={o.k === on ? tick : <View />} onPress={() => pick<V>(choose)(o.k)} />)}</Inside>
      ) : null}
    </View>
  );
  const pageSwitch = (k: SimplePageKey) => <LineRow key={k} title={pageNames[k]} end={simpleSwitch(pageNames[k], k === 'settings' ? views?.settings !== 'full' : simpleOn.includes(k), [k])} />;
  const line = (id: string, icon: Icon, title: string, onPress: () => void, sub?: string): Leaf => ({ id, words: `${title} ${sub ?? ''}`, row: <LineRow icon={icon} title={title} sub={sub} onPress={onPress} /> });

  const LEAF = {
    use: { id: 'use', words: `${t('What you use most')} ${USES.map((o) => o.label).join(' ')}`, row: choices('use', 'heart-outline', t('What you use most'), t('With Flights, the app opens on your flights'), USES.find((o) => o.k === mainUse)?.label, USES, mainUse, setMainUse) },
    quick: {
      id: 'quick',
      words: t('Quick view on every page'),
      row: (
        <LineRow
          icon="sparkles-outline"
          title={t('Quick view on every page')}
          sub={simpleOn.length === PAGES.length ? undefined : simpleOn.length ? t('{0} of {1} pages', { 0: simpleOn.length, 1: PAGES.length }) : t('Every page shows everything')}
          end={simpleSwitch(t('Quick view on every page'), simpleOn.length === PAGES.length, PAGES)}
        />
      ),
    },
    pages: {
      id: 'pages',
      words: `${t('Choose by page')} ${t('Quick view')}`,
      row: (
        <View>
          <LineRow icon="options-outline" title={t('Choose by page')} chevron={open === 'pages' ? 'up' : 'down'} onPress={() => toggle('pages')} />
          {/* Settings comes last: its own Quick view is the short page with the photos */}
          {open === 'pages' ? <Inside>{[...PAGES, 'settings' as const].map(pageSwitch)}</Inside> : null}
        </View>
      ),
    },
    look: { id: 'look', words: [t('Appearance'), t('Day and night'), ...LOOKS.map((o) => o.label)].join(' '), row: choices('look', 'contrast-outline', t('Appearance'), undefined, LOOKS.find((l) => l.k === look)?.label, LOOKS, look, setAppearance) },
    lang: { id: 'lang', words: `${t('Language')} Language ${LANGUAGES.map((l) => l.name).join(' ')}`, row: choices('lang', 'language-outline', t('Language'), undefined, langName, LANGUAGES.map((l) => ({ k: l.code as Lang, label: l.name })), lang as Lang, setLanguage) },
    temp: {
      id: 'temp',
      words: [t('Temperature'), t('Units'), ...TEMPS.map((o) => o.label)].join(' '),
      row: choices('temp', 'thermometer-outline', t('Temperature'), undefined, TEMPS.find((x) => x.k === tempChoice)?.label, TEMPS, tempChoice, (v) => { setTempChoice(v); setTempChoiceState(v); }),
    },
    cur: { id: 'cur', words: `${t('Currency')} ${t('Units')} ${TRIP_CURRENCIES.map((x) => `${x.code} ${x.label}`).join(' ')}`, row: choices('cur', 'cash-outline', t('Currency'), undefined, curLabel, TRIP_CURRENCIES.map((x) => ({ k: x.code, label: x.label })), currency as TripCurrencyCode, setUserCurrency) },
    zone: { id: 'zone', words: `${t('Home time zone')} ${t('For flight times back home')}`, row: choices('zone', 'time-outline', t('Home time zone'), t('For flight times back home'), homeZoneLabel(homeZone), HOME_ZONES.map((z) => ({ k: z.zone as string, label: z.label })), homeZone as string, (v) => void setHomeTimeZone(v)) },
    icon: canChangeIcon ? line('icon', 'color-palette-outline', t('App icon'), go('/settings-more?p=icon')) : null,
    colours: line('colours', 'color-fill-outline', t('Our logos and colours'), go('/settings-more?p=colours'), t('Gold, orange and what they mean')),
    motion: {
      id: 'motion',
      words: t('Animations'),
      row: (
        <LineRow
          icon="film-outline"
          title={t('Animations')}
          sub={phoneStill ? t("Off in your phone's settings") : t('Cards and photos move as pages open')}
          end={<Switch value={!animationsOff && !phoneStill} disabled={phoneStill} onValueChange={(v) => { lightImpact(); setAnimationsOff(!v); }} trackColor={track} accessibilityLabel={t('Animations')} />}
        />
      ),
    },
    data: line('data', 'cellular-outline', t('Data saving'), more('data'), (IOS ? t('Use less data and storage') : t('Use less data'))),
    sync: line('sync', 'sync-outline', t('Sync my devices'), openSync, t('Your copy on our server')),
    lock: line('lock', 'phone-portrait-outline', IOS ? t('Lock Screen and Dynamic Island') : t('Trip countdown'), more('trips'), t('Flight and check-in countdowns')),
    hotelLoyalty: { id: 'hotelLoyalty', words: loyaltyWords('hotel'), row: <LoyaltyRow kind="hotel" onOpen={openLoyalty} /> },
    airLoyalty: { id: 'airLoyalty', words: loyaltyWords('air'), row: <LoyaltyRow kind="air" onOpen={openLoyalty} /> },
    check: line('check', 'airplane-outline', t('Check my flights'), more('flights'), t('Something looks wrong? Ask the airline’s data again')),
    fold:
      foldable || !IOS
        ? {
            id: 'fold',
            words: t('Privacy fold'),
            row: (
              <LineRow
                icon="eye-off-outline"
                title={t('Privacy fold')}
                sub={t('Hides prices and booking references while a foldable is only partly open')}
                end={<Switch value={fold.enabled} onValueChange={(v) => { lightImpact(); setPrivacyFoldEnabled(v); }} trackColor={track} accessibilityLabel={t('Privacy fold')} />}
              />
            ),
          }
        : null,
    connect: { id: 'connect', words: `${t('Connect your AI')} ChatGPT Claude Gemini`, row: <LineRow icon="sparkles-outline" title={t('Connect your AI')} sub={t('ChatGPT, Claude, Gemini and more')} onPress={go('/connect-ai')} /> },
    phoneAi: line('phoneAi', 'hardware-chip-outline', IPAD ? t('AI on this iPad') : t('AI on this phone'), more('ai'), IOS ? t('Apple Intelligence: free and private') : t('Gemini Nano: free and private')),
    widget: widgetMakerAvailable() ? line('widget', 'color-wand-outline', t('Make a widget'), go('/widget-maker'), t(WATCH_READY ? 'For your Home Screen and Apple Watch' : 'Say what you want on your Home Screen')) : null,
    oliver: line('oliver', 'map-outline', t('Plan it like Uncharted Itinerary'), go('/plan-like-oliver'), t('A route from hotels we stayed in and filmed')),
    game: line('game', 'game-controller-outline', t('Higher or Lower'), go('/higher-lower'), t('Guess which hotel scores higher')),
    all: line('all', 'grid-outline', t('Everything StayOdds can do'), go('/features'), t('Every feature, one tap away')),
    guide: line('guide', 'book-outline', t('StayOdds guide'), () => void openExternalUrl(GUIDE_URL)),
    news: line('news', 'newspaper-outline', t("What's new"), back(openWhatsNew)),
    tour: line('tour', 'play-circle-outline', t('Quick tour'), startWalk),
    fulltour: line('fulltour', 'albums-outline', t('Tour of the full experience'), startFullWalk),
    flighttour: line('flighttour', 'airplane-outline', t('Tour of the flight page'), startFlightWalk),
    demo: line('demo', 'flask-outline', t('Demo and try-outs'), more('demo')),
    suggest: line('suggest', 'add-circle-outline', t('Suggest a hotel'), back(openSuggestHotel)),
    ideas: line('ideas', 'chatbubble-ellipses-outline', t('Feedback and ideas'), back(openFeedback)),
    rate: line('rate', 'star-outline', t('Rate StayOdds'), () => void openStoreReviewPage()),
    support: tips.length ? line('support', 'heart-outline', t('Support StayOdds'), openTips, t('Leave a tip')) : null,
    contact: line('contact', 'mail-outline', t('Contact us'), () => void openExternalUrl('mailto:hello@uncharteditinerary.com?subject=StayOdds')),
    site: line('site', 'globe-outline', t('StayOdds website'), () => void openExternalUrl('https://stayodds.com/')),
    terms: line('terms', 'document-text-outline', t('Terms of use'), () => void openExternalUrl('https://stayodds.com/terms/')),
    privacy: line('privacy', 'hand-left-outline', t('Privacy policy'), () => void openExternalUrl('https://stayodds.com/privacy/')),
    credits: line('credits', 'images-outline', t('Photo credits'), () => void openExternalUrl('https://stayodds.com/credits/')),
  } satisfies Record<string, Leaf | null>;
  type Id = keyof typeof LEAF;
  const leaf = (id: Id) => {
    const l: Leaf | null = LEAF[id];
    return l ? <View key={id}>{l.row}</View> : null;
  };
  const holder = (id: string, icon: Icon, title: string, ids: Id[], value?: string) => (
    <View key={id}>
      <LineRow icon={icon} title={title} value={value} chevron={folder === id ? 'up' : 'down'} onPress={() => { lightImpact(); setOpen(null); setFolder((f) => (f === id ? null : id)); }} />
      {folder === id ? <Inside>{ids.map(leaf).filter(Boolean)}</Inside> : null}
    </View>
  );
  const units = `${tempChoice === 'auto' ? phoneUnit : keepLtr(`°${tempChoice}`)}, ${currency}`;
  const q = query.trim().toLowerCase();
  // every word typed, in any order: "airline status", "loyalty hotel"
  const asked = q.split(/\s+/);
  const found = q ? (Object.keys(LEAF) as Id[]).filter((id) => { const w = (LEAF[id] as Leaf | null)?.words.toLowerCase(); return !!w && asked.every((x) => w.includes(x)); }) : [];
  const sideBySide = Math.min(room, 1000) >= 720;
  const first = (
    <>
      <Group>{leaf('use')}{leaf('quick')}{leaf('pages')}</Group>
      <Group>
        {leaf('look')}
        {leaf('lang')}
        {holder('units', 'thermometer-outline', t('Units'), ['temp', 'cur', 'zone'], units)}
        {LEAF.icon ? holder('app', 'color-palette-outline', t('App icon and animations'), ['icon', 'motion']) : leaf('motion')}
        {leaf('data')}
        {leaf('sync')}
        {leaf('colours')}
      </Group>
    </>
  );
  const second = (
    <Group>
      {holder('trips', 'airplane-outline', t('Trips, flights and alerts'), ['hotelLoyalty', 'airLoyalty', 'lock', 'check', 'fold'])}
      {leaf('widget')}
      {leaf('connect')}
      {holder('fun', 'game-controller-outline', t('AI and fun'), ['phoneAi', 'oliver', 'game'])}
      {holder('help', 'help-circle-outline', t('Help, tour and contact'), ['all', 'guide', 'news', 'tour', 'fulltour', 'flighttour', 'demo', 'suggest', 'ideas', 'rate', 'contact'])}
      {leaf('support')}
      {holder('about', 'document-text-outline', t('About and privacy'), ['site', 'terms', 'privacy', 'credits'])}
    </Group>
  );

  if (views != null && !simpleView) {
    return (
      <>
      <ScrollView
        onLayout={onRoom}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        style={[{ flex: 1, backgroundColor: c.bg }, lap.body]}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 44, gap: 16, maxWidth: 1000, width: '100%', alignSelf: 'center' }}
      >
        <FullFrame />
        <FullTop page="settings" title="Settings" noQuick noPlane style={{ paddingBottom: 0 }} />
        <SearchField value={query} onChange={(v) => { setQuery(v); setOpen(null); }} placeholder={t('Search settings')} />
        {q ? (
          found.length ? <Group>{found.map(leaf)}</Group> : <Text style={{ textAlign: 'center', padding: 24, fontSize: 16, color: c.secondary }}>{t('No settings match that.')}</Text>
        ) : sideBySide ? (
          <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, minWidth: 0, gap: 16 }}>{first}</View>
            <View style={{ flex: 1, minWidth: 0 }}>{second}</View>
          </View>
        ) : (
          <>{first}{second}</>
        )}
        <Text style={[st.foot, { color: c.secondary }]}>{`StayOdds ${appVersion()}`}</Text>
      </ScrollView>
      <LaptopTop lap={lap}><LaptopPlace k="switzerland" /></LaptopTop>
      {loyaltySheets}
      {tipSheet}
      {syncSheet}
      </>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: t('Settings'),
          // said again in full, as the full page sets its own and the header keeps what it was last told
          headerTitle: t('Settings'),
          headerShown: true,
          // never a large title: with the red Watch button in the header it froze the iPad for good (27 Dec 2026, every time)
          headerLargeTitle: false,
          headerBackTitle: t('Back'),
          headerTintColor: ORANGE,
          headerStyle: { backgroundColor: c.bg },
          headerLargeStyle: { backgroundColor: c.bg },
          headerTitleStyle: { color: c.label },
          ...noWatchHeader,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      />
      <ScrollView keyboardShouldPersistTaps="handled"
        style={[{ flex: 1, backgroundColor: c.bg }, lap.body]}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingTop: 8, paddingBottom: insets.bottom + 40, gap: Platform.OS === 'ios' ? 30 : 24, maxWidth: 720, width: '100%', alignSelf: 'center' }}
      >
        {views == null ? null : simplePage}
        <Text style={[st.foot, { color: c.secondary }]}>{`StayOdds ${appVersion()}`}</Text>
      </ScrollView>
      <LaptopTop lap={lap}><LaptopPlace k="switzerland" /></LaptopTop>
      {tipSheet}
      {syncSheet}
    </>
  );
}

const st = StyleSheet.create({
  look: { height: 104, borderRadius: 20, overflow: 'hidden' },
  foot: { textAlign: 'center', fontSize: 13 },
});

/** What a line holds, on a quieter ground so it reads as part of it. */
function Inside({ children }: { children: React.ReactNode }) {
  const { colors, isDark } = useThemeColors();
  return (
    <View style={{ backgroundColor: isDark ? '#292420' : colors.sand }}>
      {React.Children.toArray(children).map((k, i) => (
        <View key={(k as React.ReactElement).key ?? i} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: isDark ? '#3A322B' : '#E8DCCB' }}>{k}</View>
      ))}
    </View>
  );
}
