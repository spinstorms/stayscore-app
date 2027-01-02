import { Ionicons } from '../lib/SystemIcon';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from './SheetModal';
import { Text } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { openExternalUrl } from '../lib/api';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import { resetFeatureTips } from './FeatureTip';
import { startFullWalk, startWalk } from './HomeWalk';
import { GUIDE_URL, openAIIntro, openFeatureTour, openScoutIntro } from './WelcomeTour';
import { openFeedback, openSuggestHotel } from './SupportModals';
import { dkTone } from '../lib/appearance';

const IOS_SHEET = Platform.OS === 'ios';
const listeners = new Set<() => void>();
type GuideRow = { icon: IonName; title: string; sub: string; run: () => void };

/** Opens the Guide menu from anywhere (the Guide circle on Home). */
export function openGuide(tries = 0) {
  // the sheet lives on Home: opened from another tab before Home has ever been shown (a link straight to Explore),
  // go Home first, then open it once Home is there
  // the sheet lives on Home, and a sheet raised from a tab that isn't showing waits until you go back there (QA 12
  // Dec: Guide from Explore's menu did nothing until Home): go Home first, every time
  if (tries === 0 && listeners.size) {
    try {
      router.navigate('/' as never);
    } catch {
      // stay put
    }
    setTimeout(() => listeners.forEach((l) => l()), 300);
    return;
  }
  if (!listeners.size) {
    if (tries === 0) {
      try {
        router.navigate('/' as never);
      } catch {
        // stay put
      }
    }
    if (tries < 8) setTimeout(() => openGuide(tries + 1), 250);
    return;
  }
  listeners.forEach((l) => l());
}

type IonName = keyof typeof Ionicons.glyphMap;

/** Guide menu: the full user guide, the tours again, and the one-time tips again. */
export function GuideSheet() {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    const l = () => {
      setNote('');
      setOpen(true);
    };
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  const close = () => setOpen(false);
  // the handle says it can be pulled down, so it can (QA 12 Dec: the Guide sheet wouldn't drag down)
  const dragY = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (open) dragY.setValue(0);
  }, [open, dragY]);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.4,
      onPanResponderMove: (_e, g) => dragY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 110 || g.vy > 0.9) {
          Animated.timing(dragY, { toValue: 900, duration: 200, useNativeDriver: true }).start(() => setOpen(false));
        } else {
          Animated.spring(dragY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
        }
      },
      onPanResponderTerminate: () => Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start(),
    })
  ).current;
  // Opening the browser while this sheet is still sliding away leaves an invisible screen on iPhone
  // (the browser can't show over a closing sheet). So: close first, open the page once it's gone.
  const pendingUrl = useRef<string | null>(null);
  const openAfterClose = (url: string) => {
    pendingUrl.current = url;
    setOpen(false);
    setTimeout(flushPending, Platform.OS === 'ios' ? 900 : 350); // backup if onDismiss doesn't fire
  };
  const flushPending = () => {
    const u = pendingUrl.current;
    pendingUrl.current = null;
    if (u) setTimeout(() => void openExternalUrl(u), 60);
  };
  const section = (anchor: string) => `${GUIDE_URL}#${anchor}`;

  const to = (path: string) => () => {
    close();
    setTimeout(() => router.push(path as never), Platform.OS === 'ios' ? 500 : 350);
  };
  // the features people come for, each one tap away (Oliver, 27 Dec 2026: "the key features ... should all be on there")
  const key: GuideRow[] = [
    {
      icon: 'sparkles',
      title: 'Quick tour',
      sub: 'The best of StayOdds in six short steps',
      run: () => {
        close();
        setTimeout(startWalk, Platform.OS === 'ios' ? 450 : 300);
      },
    },
    {
      icon: 'albums-outline',
      title: 'Tour of the full experience',
      sub: 'The tabs, and everything behind them',
      run: () => {
        close();
        setTimeout(startFullWalk, Platform.OS === 'ios' ? 450 : 300);
      },
    },
    { icon: 'ribbon-outline', title: 'Hotel scores', sub: 'One score from guests, top critics and our own stays', run: to('/explore') },
    { icon: 'git-compare-outline', title: 'Compare hotels', sub: 'Two or three side by side, with a clear winner', run: to('/compare') },
    { icon: 'trophy-outline', title: 'Awards', sub: 'MICHELIN, 50 Best, StayOdds Gold and more', run: to('/awards') },
    { icon: 'airplane-outline', title: 'Live flights', sub: 'Gate, delays, landing time and flights for family', run: to('/flights') },
    { icon: 'earth-outline', title: 'Airline routes', sub: 'Airlines, alliances and airports on a globe', run: to('/airports') },
    { icon: 'wifi-outline', title: 'Flight updates on free messaging Wi-Fi', sub: 'They arrive without paid Wi-Fi on the plane', run: to('/flights') },
    { icon: 'partly-sunny-outline', title: 'Weather', sub: 'Where it is warm and dry in any month', run: to('/guest-insights?tab=weather') },
    { icon: 'pricetags-outline', title: 'A year of prices', sub: 'The cheapest and most expensive weeks to go', run: to('/guest-insights?tab=prices') },
    { icon: 'briefcase-outline', title: 'Trips', sub: 'Every hotel, flight and forecast on one map', run: to('/my-trips') },
    { icon: 'earth-outline', title: 'Passport', sub: 'A stamp for every country, flight and hotel', run: to('/flights?tab=passport') },
    { icon: 'color-palette-outline', title: 'Our logos and colours', sub: 'Gold, orange and what they mean', run: to('/settings-more?p=colours') },
    { icon: 'options-outline', title: 'Quick view or full pages', sub: 'Choose how much each page shows', run: to('/settings') },
    { icon: 'grid-outline', title: 'Everything StayOdds can do', sub: 'Every feature, one tap away', run: to('/features') },
  ];
  const rows: GuideRow[] = [
    {
      icon: 'book-outline',
      title: 'Full user guide',
      sub: 'Every feature, step by step',
      run: () => {
        openAfterClose(GUIDE_URL);
      },
    },
    ...(Platform.OS === 'ios'
      ? [
          {
            icon: 'mic-outline' as IonName,
            title: 'Siri, Shortcuts and Control Centre',
            sub: 'What to say and how to set it up',
            run: () => {
              openAfterClose(section('siri'));
            },
          },
        ]
      : []),
    {
      icon: 'apps-outline',
      title: 'Widgets',
      sub: Platform.OS === 'ios' ? 'Home Screen, Lock Screen, StandBy, CarPlay, Mac' : 'Add StayOdds to your home screen',
      run: () => {
        openAfterClose(section('widgets'));
      },
    },
    {
      icon: 'sparkles',
      title: 'Ask StayOdds (on-device AI)',
      sub: Platform.OS === 'ios' ? 'Apple Intelligence: where it is and which iPhones have it' : 'Gemini: where it is and which phones have it',
      run: () => {
        close();
        setTimeout(openAIIntro, 350);
      },
    },
    {
      icon: 'pricetags-outline',
      title: 'Rate Scout and VIP perks',
      sub: 'Cheapest dates from two price sources, and when to book with perks',
      run: () => {
        close();
        setTimeout(openScoutIntro, 350);
      },
    },
    {
      icon: 'sparkles-outline',
      // was "What's new in 1.2" on 1.3.x (QA 12 Dec): the tour shows the features, not a version
      title: 'Feature tour',
      sub: 'The main features, one screen each',
      run: () => {
        close();
        setTimeout(openFeatureTour, 350);
      },
    },
    {
      icon: 'add-circle-outline',
      title: 'Suggest a hotel',
      sub: "Loved one that is missing? Tell us",
      run: () => {
        close();
        setTimeout(openSuggestHotel, 350);
      },
    },
    {
      icon: 'chatbubble-ellipses-outline',
      title: 'Send feedback or a feature idea',
      sub: 'It comes straight to us',
      run: () => {
        close();
        setTimeout(openFeedback, 350);
      },
    },
    {
      icon: 'bulb-outline',
      title: 'Show tips again',
      sub: 'The little hints next to buttons come back',
      run: () => {
        void resetFeatureTips().then(() => setNote(t('Tips are back. You will see them as you use the app.')));
      },
    },
    {
      icon: 'images-outline',
      title: 'Photo credits',
      sub: 'Everyone whose photos we use',
      run: () => openAfterClose('https://stayodds.com/credits/'),
    },
  ];

  return (
    // iPhone / iPad: Apple's own page sheet, which drags down to close like every other sheet (QA 12 Dec: a pan on
    // our own sheet inside a see-through modal never got the touch on iOS). Android keeps the sheet with its own drag.
    <Modal
      visible={open}
      animationType="slide"
      onRequestClose={close}
      onDismiss={flushPending}
      {...(IOS_SHEET ? { presentationStyle: 'pageSheet' as const } : { transparent: true })}
    >
      {/* dimming behind the whole sheet, not only above it (a bright gap beside a narrower sheet looks like a band) */}
      <View style={IOS_SHEET ? { flex: 1 } : styles.backdrop}>
      {IOS_SHEET ? null : <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('Close')} />}
      <Animated.View
        style={[
          styles.sheet,
          IOS_SHEET ? { flex: 1, maxWidth: undefined, borderTopLeftRadius: 0, borderTopRightRadius: 0 } : { maxHeight: '90%' },
          // folded iPhone Duo: stop short of the clock column on the right (it sat on the first rows' arrows)
          insets.right > 40 ? { paddingRight: insets.right + 6 } : null,
          { backgroundColor: isDark ? dkTone('#1C1916') : '#FFFFFF', transform: [{ translateY: dragY }] },
        ]}
      >
        {/* the drag sits on the handle and title only, so the rows below can scroll (14 rows don't fit a small phone) */}
        <View {...(IOS_SHEET ? {} : pan.panHandlers)}>
          <View style={styles.handle} />
          <Text style={[styles.title, { color: colors.inkPrimary }]} accessibilityRole="header">
            {t('Guide')}
          </Text>
        </View>
        <ScrollView style={IOS_SHEET ? { flex: 1 } : { flexShrink: 1 }} contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
        {[...key, null, ...rows].map((r) => r === null ? (
          <Text key="help" style={[styles.title, { fontSize: 18, marginTop: 22, color: colors.inkPrimary }]} accessibilityRole="header">{t('More help')}</Text>
        ) : (
          <Pressable
            key={r.title}
            onPress={() => {
              lightImpact();
              r.run();
            }}
            style={[styles.row, { borderColor: isDark ? dkTone('#3A302A') : '#F0E2D6' }]}
            accessibilityRole="button"
          >
            <View style={styles.icon}>
              <Ionicons name={r.icon} size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.rowTitle, { color: colors.inkPrimary }]}>{t(r.title)}</Text>
              <Text style={[styles.rowSub, { color: colors.inkSecondary }]}>{t(r.sub)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.inkSecondary} />
          </Pressable>
        ))}
        </ScrollView>
        {/* under the list, so it shows wherever the list is scrolled to */}
        {note ? <Text style={[styles.note, { marginBottom: insets.bottom + 12 }]}>{note}</Text> : null}
      </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 18, paddingTop: 10, maxWidth: 620, width: '100%', alignSelf: 'center' },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#D6C6B8', alignSelf: 'center', marginBottom: 10 },
  title: { fontSize: 22, fontWeight: '900', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 17, fontWeight: '800' },
  rowSub: { fontSize: 15, lineHeight: 20, marginTop: 2 },
  note: { color: '#E8501A', fontWeight: '700', fontSize: 13.5, marginTop: 12, textAlign: 'center' },
});
