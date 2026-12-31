import AsyncStorage from '@react-native-async-storage/async-storage';
import { fmtNum } from '../lib/format';
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useRef, useState } from 'react';
import { useSplashVisible } from '../lib/splashState';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { openExternalUrl } from '../lib/api';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { requestLocation } from '../lib/nearby';
import { useFootInPopUp } from '../lib/navButtons';
import { useThemeColors } from '../lib/theme';
import { useStayOdds } from '../lib/store';
import { aiSelfTest, useOnDeviceAI } from '../lib/onDeviceAI';
import { openFeedback, openSuggestHotel } from './SupportModals';
import { dkTone } from '../lib/appearance';
import { shade, type SubjectKey } from '../lib/palette';
import { router } from 'expo-router';
import { AILogoRow } from './AILogos';

// v2 (3 Dec 2026): the score-first welcome, shown once to everyone, existing users too
const SEEN_KEY = 'stayodds_welcome_tour_v2';
// 1.6 (24 Dec 2026): Compare on a map and live flights first, shown once to everyone who had the app before
const WHATS_NEW_KEY = 'stayodds_whats_new_1_6_v1';
// the AI and Rate Scout pages, opened from the Guide only (no longer pop up by themselves)
const AI_KEY = 'stayodds_ai_intro_v2';

/** Opens the "What's new" tour from anywhere (the Home shortcut uses it). */
const openListeners = new Set<(mode: 'welcome' | 'new' | 'ai' | 'scout' | 'tour') => void>();
export function openWhatsNew() {
  openListeners.forEach((l) => l('new'));
}
/** Every feature, newest first (the Guide's Feature tour). */
export function openFeatureTour() {
  openListeners.forEach((l) => l('tour'));
}
/** Replays the welcome tour (from the Guide menu). */
export function openWelcomeTour() {
  openListeners.forEach((l) => l('welcome'));
}
/** The on-device AI page on its own (Guide menu). */
/** Rate Scout + VIP perks page on its own (from the guide). */
export function openScoutIntro() {
  openListeners.forEach((l) => l('scout'));
}
export function openAIIntro() {
  openListeners.forEach((l) => l('ai'));
}
export const GUIDE_URL = 'https://stayodds.com/guide/';

type IonName = keyof typeof Ionicons.glyphMap;

const IS_IOS = Platform.OS === 'ios';

/** Where the on-device AI is, what it does and which phones have it (Apple Intelligence on iPhone, Gemini Nano on Android). */
const AI_SLIDE: { icon: IonName; big: string; title: string; body: string; ai: true } = {
  icon: 'sparkles',
  big: 'Ask AI',
  title: IS_IOS ? 'Ask StayOdds with Apple Intelligence' : 'Ask StayOdds with Gemini',
  body: IS_IOS
    ? 'Type a sentence in the Home or Explore search, like "quiet beach hotel for two in May", and tap Ask. Apple Intelligence finds and explains matching hotels from StayOdds scores, answers questions on hotel pages, sums up Rate Scout and reads booking emails. You can also say "Ask StayOdds" to Siri. It needs iPhone 15 Pro or newer with iOS 26 and Apple Intelligence turned on in Settings. It runs on your iPhone: free, private, no internet needed.'
    : 'Type a sentence in the Home or Explore search, like "quiet beach hotel for two in May", and tap Ask. Gemini Nano finds and explains matching hotels from StayOdds scores, answers questions on hotel pages, sums up Rate Scout and reads booking emails. It works on phones with Gemini Nano: Pixel 9 and 10, Galaxy S26 and some Xiaomi, Honor and vivo phones. The first time, Android downloads it in the background. It runs on your phone: free and private.',
  ai: true,
};

/** Connect your AI: ChatGPT, Claude, Gemini and Grok can check StayOdds (Oliver 15 Dec 2026, from Tripsy's start-up). */
const CONNECT_SLIDE: { icon: IonName; big: string; title: string; body: string; ai?: true; connect: true } = {
  icon: 'link',
  big: 'Connect AI',
  title: 'Use StayOdds in ChatGPT, Claude, Gemini or Grok',
  body: 'Connect StayOdds to the AI assistant you already use, then ask it things like "best hotels in Bali for a honeymoon". It checks StayOdds scores, prices and what guests say. Claude takes one tap; the others take a minute.',
  connect: true,
};

/** Rate Scout: cheapest dates from both price sources, and the VIP perks rate pushed first. */
const SCOUT_SLIDE: { icon: IonName; big: string; title: string; body: string; ai?: true } = {
  icon: 'pricetags',
  big: 'Rate Scout',
  title: 'Find the cheapest dates, with VIP perks',
  body: 'On a hotel page, pick 3 to 7 nights and tap Find cheapest dates. Rate Scout checks live prices for the next six weeks, or across the season, from two sources: the standard rate and the WhataHotel! VIP perks rate (breakfast, hotel credit, upgrades when available). It shows whichever is cheaper, cheapest first. Your trip’s hotel shows up on Home by itself. When you see the ribbon, Book with VIP perks gets you the extras, often for the same price or less. Works on every phone.',
};

/** Short versions for the welcome: the full pages (Guide menu) did not fit a folded iPhone Duo without scrolling. */
const SCOUT_SHORT: typeof SCOUT_SLIDE = {
  ...SCOUT_SLIDE,
  body: 'On a hotel page, tap Find cheapest dates. Rate Scout checks live prices for the weeks ahead and lists the cheapest stays first, with free breakfast or hotel credit when a VIP rate includes it.',
};
const AI_SHORT: typeof AI_SLIDE = {
  ...AI_SLIDE,
  body: 'Type a sentence like "quiet beach hotel for two in May" in the search on Home, then tap Ask. It picks hotels that fit from StayOdds scores. It runs on your phone, so it is free and private.',
};

/** Compare, with the map of how far each hotel is from everything (24 Dec 2026). */
const COMPARE_SLIDE: { icon: IonName; big: string; title: string; body: string } = {
  icon: 'git-compare',
  big: 'Compare',
  title: 'Two hotels, one clear winner',
  body: 'Put two or three hotels side by side and see which scores higher and why. The map shows how far apart they are, and which is closer to the airport, the beach and town.',
};

/** Live flights: the second thing people come for (Oliver 24 Dec 2026: hotels and live flights first, AI later). */
const FLIGHTS_SLIDE: { icon: IonName; big: string; title: string; body: string } = {
  icon: 'airplane',
  big: 'Live flights',
  title: 'Follow your flight from gate to landing',
  body: IS_IOS
    ? 'Add your flight number and see the gate, delays and landing time in the app, on your Lock Screen and on your Apple Watch. You can follow a flight for family and friends too.'
    : 'Add your flight number and see the gate, delays and landing time, with a countdown in your notifications and on your widgets. You can follow a flight for family and friends too.',
};

const SLIDES: { icon: IonName; big: string; title: string; body: string; ai?: true }[] = [
  {
    icon: 'ribbon',
    big: '93%',
    title: 'One honest score for every hotel',
    body: 'The odds you will love your stay, for {count} hotels, worked out from real reviews, top critics and our own stays. Not adverts.',
  },
  {
    icon: 'people',
    big: '3 sides',
    title: 'Guests vs critics vs us',
    body: "Real guests on Tripadvisor, Google and booking sites. Top critics: MICHELIN Keys, World's 50 Best, Forbes, Travel + Leisure, LA LISTE. And the hotels we've stayed in and filmed. When they agree, book with confidence.",
  },
  COMPARE_SLIDE,
  FLIGHTS_SLIDE,
  {
    icon: 'map',
    big: 'Trip 92%',
    title: 'Then plan the whole trip',
    body: 'Build a multi-stop trip on a 3D globe with hotels, flights and transfers, live prices for every night and the weather at each stop. Every flight lands in your Passport, and the trip stays on your Lock Screen, Watch and in the car.',
  },
  SCOUT_SHORT,
  AI_SHORT,
  CONNECT_SLIDE,
  {
    icon: 'navigate',
    big: 'Near you',
    title: 'The best odds near you',
    body: 'See the highest-scoring hotels around you, on your widgets, Watch and in the car, with a heads-up as you pass one.',
  },
];


/** What's new, 28 Dec 2026 (Oliver: "people might try and find out what the new features are and not know anything about them"):
 *  each page in the colour of its subject (lib/palette.ts). Change these pages whenever a big update goes out. */
const NEW_NOW: { icon: IonName; big: string; title: string; body: string; k: SubjectKey; ai?: true; connect?: true }[] = [
  {
    icon: 'images',
    big: 'Photos',
    title: 'A hotel opens as photos',
    body: 'Tap a photo for its scores, prices, weather or what is nearby. The page is now the same on every phone and tablet.',
    k: 'ours',
  },
  {
    icon: 'trophy',
    big: 'Awards',
    title: 'Award lists in Explore',
    body: 'In Explore, tap Awards. StayOdds Gold is first, then 50 Best, La Liste, MICHELIN and Travel + Leisure.',
    k: 'critics',
  },
  {
    icon: 'git-compare',
    big: 'Compare',
    title: 'Slide through the weather',
    body: 'In Compare, tap Weather and slide along the coloured line. The month changes at every hotel at once.',
    k: 'sun',
  },
  {
    icon: 'image',
    big: 'Trips',
    title: "Choose your trip's photo",
    body: 'Open a trip and tap Change photo. Pick the country, one of your hotels or a photo of your own.',
    k: 'travel',
  },
  {
    icon: 'ribbon',
    big: 'Reviews',
    title: 'Every review at a glance',
    body: 'Open a hotel and tap Reviews. Our own stay comes first where we have filmed it, then guests, critics and awards, with their own logos.',
    k: 'critics',
  },
  {
    icon: 'medal',
    big: 'Gold',
    title: 'The best hotels wear gold',
    body: 'Gold is for hotels with an expert award, lots of reviews and 97% or more. Orange means we stayed there ourselves and recommend it. Gold with an orange ring is both.',
    k: 'ours',
  },
  {
    icon: 'color-palette',
    big: 'Colours',
    title: 'Every colour means one thing',
    body: 'Orange is StayOdds and anything you tap. Green is guests, yellow is sunshine and blue is water. See them all, for day and night, in Settings under Our logos and colours.',
    k: 'ours',
  },
  {
    icon: 'sunny',
    big: 'Weather',
    title: 'See the best time to go',
    body: 'Open a hotel and tap Weather. Yellow months are dry, blue months are wet, and the best month has a gold star.',
    k: 'sun',
  },
  {
    icon: 'compass',
    big: 'Nearby',
    title: 'What is around your hotel',
    body: 'Open a hotel and tap Nearby for beaches, sights and places to eat close by, with how far each one is.',
    k: 'water',
  },
  {
    icon: 'airplane',
    big: 'Share',
    title: 'Send a live flight link',
    body: 'Open a flight and tap Share. The live link is now at the top, so friends can follow the flight on a map without the app.',
    k: 'travel',
  },
];

/** New in 1.6: shown once to everyone who already had the app, and from Home's What's new. Hotels and flights first,
 *  Connect your AI last (Oliver 24 Dec 2026: "I don't think that should be the first thing which pops up"). */
const NEW_16: { icon: IonName; big: string; title: string; body: string; ai?: true; connect?: true }[] = [
  COMPARE_SLIDE,
  FLIGHTS_SLIDE,
  {
    icon: 'calendar',
    big: 'Prices',
    title: 'Live prices for your dates, on the map',
    body: 'On the Map tab, tap Prices for your dates and pick your nights. Each hotel shows its live price a night, and you can hide the ones over your budget.',
  },
  {
    icon: 'earth',
    big: 'Passport',
    title: 'Your flights on a departure board',
    body: 'In Flights, tap Passport. Your flights roll past like an airport departure board, with a flag for each country and your routes on the globe.',
  },
  CONNECT_SLIDE,
];

/** The 1.4 features (part of the Guide's Feature tour). */
const NEW_14: { icon: IonName; big: string; title: string; body: string; ai?: true; connect?: true }[] = [
  {
    icon: 'airplane',
    big: 'Flights',
    title: 'All your flights in one place',
    body: 'Tap the plane at the top of Trips. Every flight from your trips sits on a live globe, with a countdown, the gate when it is known and the weather where you land. Tap a flight to jump to its trip and hotel, and back again.',
  },
  {
    icon: 'earth',
    big: 'Passport',
    title: 'Your year on a globe',
    body: "In Flights, tap Passport. The year's routes are drawn on the globe with a round flag for every country, plus your miles, hours in the air, airports and airlines. Tap the share button to send your flight log.",
  },
  {
    icon: 'flag',
    big: 'Flags',
    title: 'Country flags on your trip',
    body: 'Zoom out on a trip map and each country on the trip shows its flag and name under its hotels, so a trip like Bangkok, Bali and the Maldives reads at a glance.',
  },
  {
    icon: 'partly-sunny',
    big: 'Weather',
    title: 'Weather for every stop',
    body: 'Tap the weather button at the top of Trips for the forecast at each stop, with a day-by-day view. Further ahead, you get what the weather is usually like for those dates.',
  },
  ...(IS_IOS
    ? [
        {
          icon: 'phone-portrait' as IonName,
          big: 'Live',
          title: 'Your flight on the Lock Screen',
          body: "On the day you fly, a Lock Screen card starts by itself, with the plane moving along the route and the weather where you land. Before then, the Dynamic Island counts down the days. Your hotel's card shows today's weather too.",
        },
        {
          icon: 'apps' as IonName,
          big: 'Widgets',
          title: 'New widgets you can set up',
          body: 'New widgets for trip weather, Passport, Price watch and Packing. Touch and hold any StayOdds widget, tap Edit Widget and choose which trip or hotel it shows. Apple Watch has more complications, and each Watch page names the one below it.',
        },
      ]
    : []),
  {
    icon: 'snow',
    big: 'Lapland',
    title: 'Northern Lights hotels',
    body: 'Glass igloos, treehouses and ice hotels in Finnish, Swedish and Norwegian Lapland, scored from guest reviews, critics and YouTube creators who stayed. Search "Lapland" in Explore.',
  },
];

/** The 1.2 features and how to use them (the end of the Guide's Feature tour). */
const WHATS_NEW: { icon: IonName; big: string; title: string; body: string; ai?: true }[] = [
  {
    icon: 'navigate',
    big: 'Near you',
    title: 'Top StayOdds near you',
    body: 'Home now opens on the best-scoring hotels around you. Tap Map to see them around your blue dot, or tap the arrow button on the map at any time.',
  },
  {
    icon: 'notifications',
    big: 'Alerts',
    title: 'Nearby alerts',
    body: IS_IOS
      ? 'Tap Alerts beside Map and choose "Always". When you pass within about 2 km of a hotel scoring 85% or more, you get a heads-up (once a week per hotel). StayOdds never saves your location on its servers.'
      : 'Tap Alerts beside Map and choose "Allow all the time". When you pass within about 2 km of a hotel scoring 85% or more, you get a heads-up (once a week per hotel). StayOdds never saves your location on its servers.',
  },
  {
    icon: 'map',
    big: 'Map',
    title: 'Every hotel, on the map',
    body: 'On any hotel page, tap Map to jump straight to it. Scores sit on the pins, and the drawer lists every stay in view.',
  },
  {
    icon: 'apps',
    big: 'Widgets',
    title: 'Widgets with your scores',
    body: IS_IOS
      ? 'Touch and hold the Home Screen, tap Edit, then Add Widget and pick StayOdds: Best near you, Trip, Hotel Score, VS, Next leg, Top pick, Watchlist and Comparison map. Touch and hold a Hotel Score widget, then tap Edit Widget, to choose its style. They also work on the Lock Screen and in StandBy.'
      : 'Touch and hold your home screen, tap Widgets and pick StayOdds: Best near you, Trip, Hotel Score, Watchlist and Latest film.',
  },
  ...(IS_IOS
    ? [
        {
          icon: 'car-sport' as IonName,
          big: 'CarPlay',
          title: 'In the car and on your Mac',
          body: 'CarPlay (iOS 26): on your iPhone go to Settings › General › CarPlay › your car › Widgets › Add Widget and choose StayOdds. Mac: System Settings › Desktop & Dock › turn on "Use iPhone widgets", then add StayOdds from Edit Widgets.',
        },
        {
          icon: 'watch' as IonName,
          big: 'Watch',
          title: 'StayOdds on Apple Watch',
          body: 'Open StayOdds on your Watch for your trip score, the top-rated hotels, every flight, boat and transfer with countdowns, and the flight timer. To add it to your watch face, touch and hold the face, tap Edit, swipe to Complications and pick StayOdds.',
        },
      ]
    : []),
  {
    icon: 'mail-open',
    big: 'Import',
    title: 'Import your bookings',
    body: 'In Trips, tap ••• › Import bookings: paste a confirmation email, read a screenshot, or find bookings in your calendar. You can also share a booking email or PDF straight to StayOdds. Flights, boats and transfers land on your timeline.',
  },
  {
    icon: 'people',
    big: 'Together',
    title: 'Sync and plan together',
    body: 'In Trips, tap ••• › Share to plan together. Send the link and your partner can add hotels from their own phone. "Sync my devices" keeps your trips on all your phones and tablets.',
  },
  ...(IS_IOS
    ? [
        {
          icon: 'mic' as IonName,
          big: 'Shortcuts',
          title: 'Ask for a score',
          body: 'Say or type "What\'s a hotel\'s score in StayOdds" or "Show Bali hotels in StayOdds". In Control Centre, tap + to add the StayOdds My trip and Compare buttons.',
        },
      ]
    : []),
];

/** The welcome for first launch: hotels, Compare, live flights, trips, then prices and AI. Shown once; never blocks anyone who has used the app before. */
export function WelcomeTour() {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  useFootInPopUp(visible);
  // never over the loading screen: it opens as that leaves (25 Dec 2026, seen on iPad)
  const splash = useSplashVisible();
  const [mode, setMode] = useState<'welcome' | 'new' | 'ai' | 'scout' | 'tour'>('welcome');
  const [aiOverride, setAiOverride] = useState<ReturnType<typeof useOnDeviceAI> | null>(null);
  const aiLive = useOnDeviceAI();
  const ai = aiOverride || aiLive;
  const [aiTest, setAiTest] = useState<{ busy?: boolean; ok?: boolean; detail?: string; ms: number } | null>(null);
  const runAiTest = async () => {
    if (aiTest?.busy) return;
    setAiTest({ busy: true, ms: 0 });
    const r = await aiSelfTest();
    setAiOverride(r.status);
    setAiTest({ ok: r.ok, detail: r.detail, ms: r.ms });
  };
  const [index, setIndex] = useState(0);
  const { hotels } = useStayOdds();
  // "4,000+": rounded down to the thousand so it stays true as hotels are added and matches the store listings
  // (Oliver 17 Dec: "say over 4,000 hotels instead of actually trying to pin down a number")
  const countLabel = hotels.length >= 1000 ? `${fmtNum(Math.floor(hotels.length / 1000) * 1000)}+` : hotels.length >= 100 ? `${fmtNum(Math.floor(hotels.length / 100) * 100)}+` : 'thousands of';

  // these pages open only when asked for (the Guide, Settings, What's new): the short tours in HomeWalk open by themselves
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (m: 'welcome' | 'new' | 'ai' | 'scout' | 'tour') => {
      setMode(m);
      setIndex(0);
      setVisible(true);
    };
    openListeners.add(open);
    return () => {
      openListeners.delete(open);
    };
  }, []);

  const slides = mode === 'welcome' ? SLIDES : mode === 'ai' ? [AI_SLIDE, SCOUT_SLIDE] : mode === 'scout' ? [SCOUT_SLIDE] : mode === 'tour' ? [...NEW_NOW, ...NEW_16.filter((x) => !x.connect), SCOUT_SLIDE, ...NEW_14, ...WHATS_NEW, AI_SLIDE, CONNECT_SLIDE] : NEW_NOW;
  // open the guide only once the tour has gone (a browser can't show over a closing modal on iPhone)
  const pendingGuide = useRef(false);
  const flushGuide = () => {
    if (!pendingGuide.current) return;
    pendingGuide.current = false;
    setTimeout(() => void openExternalUrl(GUIDE_URL), 60);
  };

  const finish = async (askLocation: boolean) => {
    lightImpact();
    setVisible(false);
    setIndex(0);
    void AsyncStorage.setItem(mode === 'welcome' ? SEEN_KEY : mode === 'ai' || mode === 'scout' ? AI_KEY : WHATS_NEW_KEY, String(Date.now())).catch(() => undefined);
    if (askLocation) void requestLocation();
  };

  if (!visible || splash) return null;
  const slide = slides[Math.min(index, slides.length - 1)];
  const last = index >= slides.length - 1;
  const hero = shade('k' in slide ? (slide.k as SubjectKey) : 'ours', isDark);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => void finish(false)}>
      {/* side insets too: the iPhone Duo outer screen puts the camera and status bar on the right edge */}
      <View style={[styles.backdrop, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingLeft: insets.left + 22, paddingRight: insets.right + 22 }]}>
        <View style={[styles.card, { backgroundColor: isDark ? dkTone('#1C1916') : '#FFFFFF' }]}>
          <Pressable
            style={styles.skip}
            onPress={() => void finish(false)}
            accessibilityRole="button"
            accessibilityLabel={t('Skip the welcome tour')}
            hitSlop={10}
          >
            <Text style={[styles.skipText, { color: colors.inkSecondary }]}>{t('Skip')}</Text>
          </Pressable>
          <View style={[styles.hero, { backgroundColor: hero.bg }]}>
            <Ionicons name={slide.icon} size={34} color={hero.ink} />
            <Text style={[styles.big, { color: hero.ink }]} accessibilityElementsHidden importantForAccessibility="no" maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit>
              {t(slide.big)}
            </Text>
          </View>
          <Text style={[styles.title, { color: colors.inkPrimary }]} accessibilityRole="header" maxFontSizeMultiplier={1.35}>
            {t(slide.title)}
          </Text>
          {/* long pages (the AI page in some languages) scroll inside the card instead of pushing it off the top of the screen */}
          <ScrollView style={styles.bodyScroll} contentContainerStyle={{ flexGrow: 0 }} showsVerticalScrollIndicator={false} bounces={false}>
            <Text style={[styles.body, { color: colors.inkSecondary }]}>{t(slide.body).replace('{count}', countLabel)}</Text>
          </ScrollView>
          {'connect' in slide && slide.connect ? (
            <View style={{ alignItems: 'center', gap: 14, marginTop: 14 }}>
              <AILogoRow size={30} style={{ gap: 12 }} />
              <Pressable
                onPress={() => {
                  void finish(false);
                  setTimeout(() => router.push('/connect-ai' as never), 450);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 22, paddingVertical: 11 }, pressed && { opacity: 0.8 }]}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{t('Connect your AI')}</Text>
              </Pressable>
            </View>
          ) : null}
          {slide.ai ? (
            <>
            <Pressable
              onPress={() => void runAiTest()}
              accessibilityRole="button"
              accessibilityHint={t('Runs a quick test of the AI on this phone')}
              style={[styles.aiStatus, { backgroundColor: ai.available ? 'rgba(46,160,90,0.14)' : isDark ? dkTone('#2A2420') : '#F6EEE6' }]}
            >
              <Ionicons name={ai.available ? 'checkmark-circle' : ai.reason === 'downloading' ? 'cloud-download-outline' : 'information-circle-outline'} size={16} color={ai.available ? '#2E9F5A' : colors.inkSecondary} />
              <Text style={[styles.aiStatusText, { color: ai.available ? '#2E9F5A' : colors.inkSecondary }]}>
                {ai.available
                  ? t('Ready on this phone')
                  : ai.reason === 'downloading'
                    ? t('Downloading to this phone, check back soon')
                    : ai.reason === 'build'
                      ? IS_IOS
                        ? t('Needs StayOdds 1.3.1 or newer: update from the App Store or TestFlight')
                        : t('Needs the newest StayOdds: update from Google Play')
                      : ai.reason === 'disabled'
                        ? t('Turn on Apple Intelligence in Settings › Apple Intelligence & Siri')
                        : t('Not on this phone: you get the normal search')}
              </Text>
              <Ionicons name="flask-outline" size={14} color={colors.inkSecondary} style={{ marginLeft: 2 }} />
            </Pressable>
            <Text style={[styles.aiTestText, { color: aiTest?.ok ? '#2E9F5A' : colors.inkSecondary }]}>
              {aiTest == null
                ? t('Tap to test the AI on this phone')
                : aiTest.busy
                  ? t('Testing the AI on this phone…')
                  : aiTest.ok
                    ? t('It works: the AI on this phone answered "{0}" in {1} seconds.', { 0: aiTest.detail || "", 1: (aiTest.ms / 1000).toFixed(1) })
                    : aiTest.detail === 'no-bridge'
                      ? t('This version of StayOdds has no AI built in. Update the app.')
                      : t('The AI did not answer. What the phone said: {0}', { 0: aiTest.detail || "" })}
            </Text>
            </>
          ) : null}
          {mode === 'ai' || mode === 'scout' ? <Text style={styles.newTag}>{t('NEW IN STAYODDS 1.3')}</Text> : null}
          <View style={styles.dots} accessibilityLabel={`${index + 1} of ${slides.length}`}>
            {slides.map((s, i) => (
              <View key={s.title} style={[styles.dot, { backgroundColor: i === index ? '#E8501A' : isDark ? dkTone('#4A3F37') : '#E6D6C5' }]} />
            ))}
          </View>
          <Pressable
            style={styles.primary}
            onPress={() => (last ? void finish(mode === 'welcome') : setIndex(index + 1))}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>{last ? (mode === 'welcome' ? t('Show hotels near me') : t('Done')) : t('Next')}</Text>
          </Pressable>
          {last ? (
            <Pressable
              onPress={() => {
                pendingGuide.current = true;
                void finish(false);
                setTimeout(flushGuide, 650); // the tour unmounts, so wait for its fade-out
              }}
              accessibilityRole="link"
              hitSlop={8}
            >
              <Text style={[styles.secondary, { color: '#E8501A' }]}>{t('Read the full user guide')}</Text>
            </Pressable>
          ) : null}
          {last && mode === 'welcome' ? (
            <View style={styles.helpRow}>
              <Pressable
                style={[styles.helpBtn, { borderColor: isDark ? dkTone('#4A3F37') : '#E6D6C5' }]}
                onPress={() => {
                  void finish(false);
                  setTimeout(openSuggestHotel, 450);
                }}
                accessibilityRole="button"
              >
                <Ionicons name="add-circle-outline" size={16} color="#E8501A" />
                <Text style={[styles.helpText, { color: colors.inkPrimary }]}>{t('Suggest a hotel')}</Text>
              </Pressable>
              <Pressable
                style={[styles.helpBtn, { borderColor: isDark ? dkTone('#4A3F37') : '#E6D6C5' }]}
                onPress={() => {
                  void finish(false);
                  setTimeout(openFeedback, 450);
                }}
                accessibilityRole="button"
              >
                <Ionicons name="chatbubble-ellipses-outline" size={16} color="#E8501A" />
                <Text style={[styles.helpText, { color: colors.inkPrimary }]}>{t('Send feedback')}</Text>
              </Pressable>
            </View>
          ) : null}
          {last && mode === 'welcome' ? (
            <Pressable onPress={() => void finish(false)} accessibilityRole="button" hitSlop={8}>
              <Text style={[styles.secondary, { color: colors.inkSecondary }]}>{t('Not now')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', paddingHorizontal: 22 },
  card: { borderRadius: 26, padding: 24, paddingTop: 34, alignItems: 'center', maxWidth: 460, width: '100%', alignSelf: 'center', maxHeight: '100%', flexShrink: 1 },
  bodyScroll: { flexGrow: 0, flexShrink: 1, alignSelf: 'stretch' },
  skip: { position: 'absolute', top: 16, right: 18 },
  helpRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' },
  helpBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  helpText: { fontSize: 13.5, fontWeight: '700' },
  skipText: { fontSize: 14, fontWeight: '700' },
  hero: { alignSelf: 'stretch', borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 22, paddingHorizontal: 14, marginTop: 14 },
  big: { fontSize: 38, fontWeight: '900' },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center', marginTop: 16 },
  body: { fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 10 },
  aiStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  aiStatusText: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  aiTestText: { fontSize: 12.5, lineHeight: 17, textAlign: 'center', marginTop: 8, paddingHorizontal: 6 },
  newTag: { marginTop: 14, fontSize: 11.5, fontWeight: '900', letterSpacing: 1.2, color: '#E8501A' },
  dots: { flexDirection: 'row', gap: 6, marginTop: 20 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  primary: {
    marginTop: 20,
    backgroundColor: '#E8501A',
    borderRadius: 16,
    paddingVertical: 14,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  secondary: { fontSize: 14, fontWeight: '700', marginTop: 14 },
});
