import { PageRail } from '../components/PageRail';
import { TABS } from '../components/tabList';
import { noWatchHeader, planeHeader } from '../components/WatchHeader';
import { planeBelongs } from '../lib/watchPlaces';
import { ScreenEnter } from '../components/Motion';
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useSyncExternalStore } from 'react';
import { startSendingLandings } from '../lib/flightShareBack';
import { watchFlightLive } from '../lib/liveFlight';
import { Alert, BackHandler, Image, LogBox, Platform, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { enableFreeze } from 'react-native-screens';
import { BRAND } from '../lib/brand';
import { startShareWatcher } from '../lib/bookingImportNative';
import { useQuickActions } from '../lib/quickActions';
import { useOpenOnFlights } from '../lib/openOnFlights';
import { watchPendingShares } from '../lib/pendingShare';
import { tidyDemoLive } from '../lib/demoTrip';
import { GoogleMapsStarter } from '../components/map/GoogleMap';
import { UpdateReadyBanner } from '../components/UpdateReadyBanner';
import TentFlightView from '../components/TentFlightView';
import { useLanguage, t } from '../lib/i18n';
import { useSideInsetStyle } from '../lib/layout';
import { StayOddsProvider } from '../lib/store';
import { StayOddsSplashOverlay } from '../components/StayOddsSplashOverlay';
import { SupportHost } from '../components/SupportModals';
import { DirectionsHost } from '../components/DirectionsSheet';
import { FoundTripHost } from '../components/FoundTripHost';
import { Colors, Fonts, useThemeColors } from '../lib/theme';
import { isClearing, onClearing } from '../lib/restart';
import { useNavButtonsLook } from '../lib/navButtons';
import { useStatusBarLook } from '../lib/useScreenStatusBar';
import { restoreAppearance } from '../lib/appearance';
import { setMapBottomInset, setMapLeadingInset } from '../lib/widgetSync';
import { noteAppOpened, reviewOnNewPage } from '../lib/storeReview';
import { installNotificationRouting } from '../lib/localNotifications';
import { dkTone } from '../lib/appearance';
import { useFonts } from 'expo-font';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';
import { useAnimationsOff } from '../lib/reduceMotion';
import { CUSTOM_FONTS, FONT_FILES, markFontsReady } from '../lib/fonts';
import { tapAwayFromKeyboard } from '../lib/tapAway';
import { CrashTrail } from '../components/CrashTrail';

// Debug builds only: two native notices filled the yellow "Open debugger to view warnings" banner and hid real ones
// (QA 12 Dec 2026). "(ADVICE) ... has a shadow set" is React Native's performance tip for shadows on views without
// a solid background (glass and photo cards, drawn that way on purpose); "Sending onAnimatedValueUpdate with no
// listeners" is React Native's own native-driver event sent after a listener has gone. Neither is a fault.
if (__DEV__) {
  LogBox.ignoreLogs([/\(ADVICE\) View #\d+ of type .* has a shadow set/, 'Sending `onAnimatedValueUpdate` with no listeners registered']);
}

// the app's own Light / Dark choice, applied before the first screen draws
restoreAppearance();
// The iPhone keeps how much of a map a panel covers, also when the app is closed on that map: the next map, on Home, then turned to the wrong side of
// the world (China Eastern's routes over Australia, iPad, 2 Jan 2027)
if (Platform.OS === 'ios') { setMapLeadingInset(0); setMapBottomInset(0); }
void noteAppOpened(); // install date for the store rating rules (never prompts)

// Freeze inactive tabs & background stack screens so heavy off-screen views
// (Map, Explore, Compare, Trips) don't burn Android JS/UI frames while hidden.
if (Platform.OS !== 'web') {
  enableFreeze(true);
}

function RootLayout() {
  // the whole app redraws in the new language when it changes
  const lang = useLanguage();
  const { isDark } = useThemeColors();
  const animationsOff = useAnimationsOff();
  // the store's rating box waits for a page to open, so it never lands on a question
  const path = usePathname();
  useEffect(() => reviewOnNewPage(), [path]);
  // Android: Newsreader + Plus Jakarta Sans ship inside the app; wait the moment they take to load so text never jumps
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const fontsDone = !CUSTOM_FONTS || fontsLoaded || Boolean(fontError);
  if (fontsDone && CUSTOM_FONTS && fontsLoaded) markFontsReady();
  // restarting into an update: every page goes first (lib/restart.ts). The same dark page and icon as when the app opens
  const clearing = useSyncExternalStore(onClearing, isClearing, isClearing);
  if (!fontsDone) return null;
  if (clearing) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0B1720' }}><Image source={require('../assets/images/splash-icon.png')} style={{ width: 170, height: 170 }} resizeMode="contain" fadeDuration={0} /></View>;

  return (
    <SafeAreaProvider {...tapAwayFromKeyboard}>
      <StayOddsProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        {/* the Animations switch: everything Reanimated moves goes straight to its place */}
        {animationsOff ? <ReducedMotionConfig mode={ReduceMotion.Always} /> : null}
        {/* Android: starts Google Maps from a place no page can take away (black maps, 29 Dec 2026) */}
        <GoogleMapsStarter />
        <CrashTrail />
        <RootStack key={lang} />
        <PageRail tabs={TABS} />
        {/* iPhone Duo / foldable stood up half-folded on a flight day: a live flight board on the map (Oliver 11 Dec) */}
        {Platform.OS !== 'web' ? <TentFlightView /> : null}
        <StayOddsSplashOverlay />
        <SupportHost />
        <DirectionsHost />
        {/* a booking somebody forwarded: "We found a trip", on any page */}
        {Platform.OS !== 'web' ? <FoundTripHost /> : null}
        {Platform.OS !== 'web' ? <UpdateReadyBanner /> : null}
      </StayOddsProvider>
    </SafeAreaProvider>
  );
}

function RootStack() {
  const router = useRouter();
  const animationsOff = useAnimationsOff();
  // Home Screen quick actions (press and hold the icon): My trip, Around me, Search hotels, Rate Scout
  useQuickActions();
  useOpenOnFlights();
  // 1.3.6: banners while the app is open and tapped reminders opening their page (does nothing on older builds)
  useEffect(() => {
    installNotificationRouting();
  }, []);
  // a landing time read off the plane's screen goes to the link you shared as soon as there is internet
  useEffect(() => startSendingLandings(), []);
  // Android: pressing Back on the first screen asks before closing the app (Google Play tester feedback, 8 Dec 2026).
  // Registered here, before the navigator's own handler, so Back still goes back normally everywhere else and the
  // question only appears when there is nowhere left to go back to.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let asking = false;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      try {
        if (router.canGoBack()) return false;
      } catch {
        // fall through to the question
      }
      if (asking) return true;
      asking = true;
      Alert.alert(
        t('Close StayOdds?'),
        undefined,
        [
          { text: t('Cancel'), style: 'cancel', onPress: () => { asking = false; } },
          { text: t('Exit'), style: 'destructive', onPress: () => { asking = false; BackHandler.exitApp(); } },
        ],
        { cancelable: true, onDismiss: () => { asking = false; } },
      );
      return true;
    });
    return () => sub.remove();
  }, [router]);
  // a booking shared to StayOdds from Gmail, Files or Photos opens the Trip Planner's import sheet
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const search = (q: string) => {
      try {
        router.push({ pathname: '/explore', params: { q } });
      } catch {
        // ignore
      }
    };
    const stopShares = startShareWatcher(() => {
      try {
        // navigate, not push: with the trips page already open, push put a second copy over the import sheet
        router.navigate('/my-trips');
      } catch {
        // the Trip Planner picks it up next time it opens
      }
    }, search);
    // Share › StayOdds on iPhone (share extension): a hotel page or map pin opens a search for that hotel
    const stopPending = watchPendingShares(search);
    // once per install: a demo flight Live Activity (iOS) or countdown notification (Android), labelled DEMO
    tidyDemoLive();
    // a real flight in the next 12 hours goes on the Lock Screen by itself (Oliver 11 Dec, BA800)
    const stopFlightLive = watchFlightLive();
    return () => {
      stopShares();
      stopPending();
      stopFlightLive();
    };
  }, [router]);
  // Pushed screens (hotel breakdown, award lists) keep their content clear of the iPhone Duo rail.
  const sidePadding = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useThemeColors();
  // the clock and Wi-Fi follow StayOdds' own look on every page (lib/useScreenStatusBar.ts)
  const statusBarStyle = useStatusBarLook(isDark);
  useNavButtonsLook(isDark);
  // Android draws edge to edge: keep pushed screens (hotel pages, award lists) above the navigation bar
  const bottomPad = process.env.EXPO_OS === 'android' ? { paddingBottom: insets.bottom } : null;

  const hubHeader = {
    headerStyle: { backgroundColor: isDark ? dkTone('#141210') : '#F7F0E3' },
    headerTintColor: isDark ? '#FFFFFF' : colors.accent,
    headerTitleStyle: {
      fontWeight: '800' as const,
      color: isDark ? '#F5F2EC' : '#1B1A17',
      fontFamily: Fonts.sansBold,
    },
    contentStyle: { backgroundColor: isDark ? dkTone('#141210') : '#F7F0E3', ...sidePadding, ...bottomPad },
  };

  return (
    <Stack
      // every page's content floats up as it opens, on top of the slide-in (Oliver 20 Dec)
      // Not the tabs on iPhone and iPad: each tab's page already floats up by itself, and moving the whole tab area while
      // iOS measured the space under the clock left Home's menu button over the clock and dead to taps until you changed
      // tab (found 25 Dec 2026, iPhone 17 Pro Max, every cold start)
      screenLayout={({ navigation, route, children }) => (Platform.OS === 'ios' && route.name === '(tabs)' ? <>{children}</> : <ScreenEnter navigation={navigation}>{children}</ScreenEnter>)}
      screenOptions={({ navigation, route }) => ({
        headerStyle: { backgroundColor: isDark ? colors.bgWhite : colors.sand },
        headerTintColor: isDark ? '#FFFFFF' : colors.accent,
        headerTitleStyle: { fontWeight: '700', color: colors.inkPrimary, fontFamily: Fonts.sansBold },
        headerShadowVisible: false,
        // the arrow alone on every page, as on most already
        headerBackButtonDisplayMode: 'minimal' as const,
        ...(planeBelongs(route.name) ? planeHeader(isDark) : noWatchHeader),
        ...(Platform.OS === 'ios' ? { statusBarStyle } : null),
        // one push for every page on Android, like iOS's: slides in from the right over the page before (Oliver 20 Dec)
        // with the Animations switch off, pages fade instead of sliding across
        animation: animationsOff ? 'fade' : Platform.OS === 'android' ? 'ios_from_right' : 'default',
        contentStyle: { backgroundColor: colors.bgCanvas, ...sidePadding, ...bottomPad },
        // At night the native Back was a pale grey "< Back" pill with dark text on every pushed screen (road trip,
        // collections, award lists...; QA 12 Dec 2026). In dark mode on iOS each pushed screen gets the hotel page's
        // dark circle with a white chevron instead. A screen's own Stack.Toolbar on the left still wins.
        ...(Platform.OS === 'ios' && isDark
          ? {
              headerBackVisible: false,
              unstable_headerLeftItems: ({ canGoBack }: { canGoBack?: boolean }) =>
                canGoBack
                  ? [
                      {
                        type: 'button' as const,
                        label: '',
                        accessibilityLabel: t('Back'),
                        icon: { type: 'sfSymbol' as const, name: 'chevron.backward' as const },
                        variant: 'prominent' as const,
                        tintColor: '#3A302A',
                        onPress: () => navigation.goBack(),
                      },
                    ]
                  : [],
            }
          : null),
      })}
    >
      {/* The tabs pad their own screens, so the system tab bar / rail itself stays at the edge. */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: { backgroundColor: colors.bgCanvas } }} />
      <Stack.Screen name="join" options={{ title: '', headerBackTitle: t('Back') }} />
      <Stack.Screen name="link" options={{ title: '', headerBackTitle: t('Back') }} />
      <Stack.Screen name="awards" options={{ title: t('Award Lists'), headerBackTitle: t('Back') }} />
      <Stack.Screen name="airport-board" options={{ title: t('Airport boards'), headerTitle: '', headerBackTitle: t('Back') }} />
      <Stack.Screen name="place" options={{ title: t('What to see'), headerTitle: '', headerBackTitle: t('Back') }} />
      <Stack.Screen name="where-cheap" options={{ title: t('Where is cheap'), headerTitle: '', headerBackTitle: t('Back') }} />
      <Stack.Screen name="brand-prices" options={{ title: t('What each brand costs'), headerTitle: '', headerBackTitle: t('Back') }} />
      <Stack.Screen name="collections" options={{ title: t('Collections'), headerBackTitle: t('Back') }} />
      <Stack.Screen
        name="guest-insights"
        options={{
          title: t('Insights'),
          headerBackTitle: t('Back'),
          ...hubHeader,
        }}
      />
      {/* Unified sliding Hub pages (Trips · Watch · Deals · Holidays) */}
      <Stack.Screen
        name="trips"
        options={{
          title: t('My Trips'),
          headerBackTitle: t('Back'),
          ...hubHeader,
        }}
      />
      <Stack.Screen
        name="videos"
        options={{
          title: t('Episodes & Shorts'),
          headerBackTitle: t('Back'),
          headerStyle: { backgroundColor: '#E8501A' },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: {
            fontWeight: '800' as const,
            color: '#FFFFFF',
            fontFamily: Fonts.sansBold,
          },
          contentStyle: { backgroundColor: '#E8501A', ...sidePadding, ...bottomPad },
        }}
      />
      <Stack.Screen
        name="offers"
        options={{
          title: t('Deals & Gear'),
          headerBackTitle: t('Back'),
          ...hubHeader,
        }}
      />
      <Stack.Screen
        name="holiday-dates"
        options={{
          title: t('Holiday Dates'),
          headerBackTitle: t('Back'),
          ...hubHeader,
        }}
      />
      <Stack.Screen
        name="hotel/[id]"
        options={{
          title: `${BRAND.name} Breakdown`,
          headerBackTitle: t('Back'),
          contentStyle: { backgroundColor: colors.sand, ...bottomPad },
        }}
      />
    </Stack>
  );
}

/**
 * N7: crash and error reports (EAS Observe). Its native part arrives with the 1.3 build; 1.2 phones get the same
 * JavaScript by update, so it's only switched on when the app's own version is 1.3 or later.
 */
function withObserve<T>(C: T): T {
  try {
    const runtime = String((require('expo-updates') as { runtimeVersion?: string }).runtimeVersion || '');
    const [maj, min] = runtime.split('.').map((n) => Number(n) || 0);
    if (!(maj > 1 || (maj === 1 && min >= 3))) return C;
    const obs = require('expo-observe') as { ObserveRoot?: { wrap?: (c: T) => T } };
    return obs.ObserveRoot?.wrap ? obs.ObserveRoot.wrap(C) : C;
  } catch {
    return C;
  }
}


// Hotel pages opened from a widget, Live Activity, Spotlight or a shared link land on top of the tabs,
// so the page always has a Back button (without this the hotel page was the only screen in the stack).
export const unstable_settings = { anchor: '(tabs)' };

export default withObserve(RootLayout);
