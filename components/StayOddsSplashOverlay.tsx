import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View, AccessibilityInfo } from 'react-native';
import { setSplashVisible } from '../lib/splashState';
import * as SplashScreen from 'expo-splash-screen';

// Keep the native key splash up until this overlay has painted: the native splash used to go as soon as the first
// React view mounted, and one white frame of the empty root view flashed between the two (QA 12 Dec 2026). Called
// when this module loads, which is while app/_layout.tsx is imported, before anything renders.
try {
  void SplashScreen.preventAutoHideAsync().catch(() => undefined);
  SplashScreen.setOptions({ fade: true, duration: 180 });
} catch {
  // web or an older native build: nothing to hold
}
let hidePromise: Promise<void> | null = null;
/** lets the native splash go (once); resolves when it has gone, so the overlay's animation starts in view */
function hideNativeSplash(): Promise<void> {
  if (!hidePromise) {
    hidePromise = (async () => {
      try {
        // never wait on the native side for more than a moment
        await Promise.race([SplashScreen.hideAsync(), new Promise<void>((r) => setTimeout(r, 1200))]);
      } catch {
        // nothing to hide
      }
    })();
  }
  return hidePromise;
}
// never keep the native splash longer than this, whatever happens to the overlay
setTimeout(() => void hideNativeSplash(), 4000);
import { Text } from '../lib/TText';
import { useStayOdds } from '../lib/store';
import { Fonts, useThemeColors } from '../lib/theme';
import { t } from '../lib/i18n';
import { dkTone } from '../lib/appearance';

const HERO_IMG = require('../assets/images/hero/maldives.jpg');
const APP_ICON = require('../assets/images/icon.png');

const subtitlesFor = (count: number) => [
  count ? `${count.toLocaleString('en-GB')} luxury hotels · Real guest odds` : 'Luxury hotels · Real guest odds',
  'No paid rankings · Guests and critics side by side',
  'Weather, dining and guest reviews in one place',
];

/**
 * Editorial ShareCardV2 launch overlay displayed on cold app start while hotel
 * data hydrates. Uses bundled local photography + smooth spring/fade exit so
 * the app opens with magazine polish instead of a blank spinner.
 */
export function StayOddsSplashOverlay() {
  const { hotels } = useStayOdds();
  const SUBTITLES = subtitlesFor(hotels.length);
  const { isDark } = useThemeColors();
  const [mounted, setMounted] = useState(true);
  const [minBeatDone, setMinBeatDone] = useState(false);
  const [hardCapDone, setHardCapDone] = useState(false);
  const [lineIdx, setLineIdx] = useState(0);
  // the animation and its timers wait until the native key splash has gone, so the overlay is actually seen (QA 12
  // Dec 2026: it ran behind the held native splash and everything faded out together)
  const [live, setLive] = useState(false);
  const goLive = useRef(() => {
    void hideNativeSplash().then(() => setLive(true));
  }).current;
  useEffect(() => {
    const id = setTimeout(goLive, 4000);
    return () => clearTimeout(id);
  }, [goLive]);

  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(0.96)).current;
  const progress = useRef(new Animated.Value(0.08)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const exitedRef = useRef(false);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!live) return undefined;
    Animated.spring(scale, {
      toValue: 1,
      damping: 18,
      stiffness: 160,
      useNativeDriver: true,
    }).start();

    Animated.timing(progress, {
      toValue: 0.88,
      duration: 1400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.06, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    // no pulsing with Reduce Motion on
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => { if (!r) pulseLoop.start(); })
      .catch(() => pulseLoop.start());

    const beatTimer = setTimeout(() => setMinBeatDone(true), 850);
    const capTimer = setTimeout(() => setHardCapDone(true), 2600);
    const lineTimer = setInterval(() => setLineIdx((i) => (i + 1) % SUBTITLES.length), 1050);
    // the overlay stays in the tree after it fades out (it just draws nothing), so stop its timer and pulse then
    stopRef.current = () => {
      pulseLoop.stop();
      clearInterval(lineTimer);
    };

    return () => {
      pulseLoop.stop();
      clearTimeout(beatTimer);
      clearTimeout(capTimer);
      clearInterval(lineTimer);
    };
  }, [live, scale, progress, pulse]);

  const ready = (hotels.length > 0 && minBeatDone) || hardCapDone;

  // the screens behind keep a light status bar on the navy splash until it goes (lib/splashState)
  useEffect(() => {
    setSplashVisible(!ready);
  }, [ready]);

  useEffect(() => {
    if (!ready || exitedRef.current) return;
    exitedRef.current = true;
    Animated.timing(progress, {
      toValue: 1,
      duration: 180,
      useNativeDriver: false,
    }).start();
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1.04,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      stopRef.current?.();
      setMounted(false);
    });
  }, [ready, opacity, scale, progress]);

  if (!mounted) return null;

  const sc = {
    pageBg: '#0B1720',
    cardBg: isDark ? dkTone('#1F1B18') : '#FFEFE4',
    cardBorder: isDark ? 'rgba(255,220,185,0.22)' : 'rgba(255,244,232,0.52)',
    trackBg: isDark ? dkTone('#2E2620') : '#F2D7C3',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    sub: isDark ? '#C2B9AD' : '#4A443C',
    orange: '#E8501A',
    deep: isDark ? '#FF7A47' : '#C2410C',
  };

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['8%', '100%'],
  });

  return (
    <Animated.View
      // the overlay has a size and its navy page: wait one frame so it is on screen, then let the native splash go
      onLayout={() => requestAnimationFrame(goLive)}
      pointerEvents={ready ? 'none' : 'auto'}
      style={[
        styles.overlay,
        { backgroundColor: sc.pageBg, opacity },
      ]}
    >
      {/* Luxury Blurred Coastal Twilight + Architectural Compass Rings Backdrop */}
      <Image
        source={HERO_IMG}
        blurRadius={26}
        resizeMode="cover"
        style={styles.bgBlurPhoto}
      />
      <View style={styles.bgTwilightScrim} pointerEvents="none" />
      <View style={styles.bgWarmGlowTop} pointerEvents="none" />
      <View style={styles.bgWarmGlowBottom} pointerEvents="none" />
      <View style={styles.compassRingOuter} pointerEvents="none" />
      <View style={styles.compassRingMid} pointerEvents="none" />
      <View style={styles.compassRingInner} pointerEvents="none" />
      <View style={styles.meridianH} pointerEvents="none" />
      <View style={styles.meridianV} pointerEvents="none" />

      {/* Option A "Clean compass" (Dec 2026): no photo card, just the brand in the rings */}
      <Animated.View style={[styles.center, { transform: [{ scale }] }]}>
        <Image source={APP_ICON} style={styles.appIcon} />
        <Text style={styles.wordmarkA}>
          StayOdds<Text style={{ color: sc.orange }}>.</Text>
        </Text>
        <Text style={styles.taglineA}>{t('Your Travel Sidekick.')}</Text>
        <Text style={styles.sublineA} numberOfLines={1}>
          {SUBTITLES[lineIdx]}
        </Text>
        <View style={styles.trackA}>
          <Animated.View style={[styles.progressFill, { width: barWidth, backgroundColor: sc.orange }]} />
        </View>
        <View style={styles.fromBlock}>
          {/* the YouTube play button drawn in plain views: the icon font isn't loaded yet this early, so the old
              glyph never drew and left only its white backing square (QA 12 Dec 2026) */}
          <View style={styles.ytWrap}>
            <View style={styles.ytPill}>
              <View style={styles.ytPlay} />
            </View>
          </View>
          <Text style={styles.fromText}>
            {t('From')} <Text style={{ fontWeight: '800', color: '#FFF7F0' }}>The Uncharted Itinerary</Text> {t('on YouTube')}
          </Text>
        </View>
      </Animated.View>

    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    overflow: 'hidden',
  },
  bgBlurPhoto: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.42,
    transform: [{ scale: 1.15 }],
  },
  bgTwilightScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(9, 20, 29, 0.72)',
  },
  bgWarmGlowTop: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(232, 80, 26, 0.22)',
  },
  bgWarmGlowBottom: {
    position: 'absolute',
    bottom: -140,
    left: -90,
    width: 380,
    height: 380,
    borderRadius: 190,
    backgroundColor: 'rgba(217, 160, 102, 0.16)',
  },
  compassRingOuter: {
    position: 'absolute',
    width: 640,
    height: 640,
    borderRadius: 320,
    borderWidth: 1,
    borderColor: 'rgba(255, 226, 198, 0.11)',
  },
  compassRingMid: {
    position: 'absolute',
    width: 490,
    height: 490,
    borderRadius: 245,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 226, 198, 0.16)',
  },
  compassRingInner: {
    position: 'absolute',
    width: 360,
    height: 360,
    borderRadius: 180,
    borderWidth: 1,
    borderColor: 'rgba(232, 80, 26, 0.22)',
  },
  meridianH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 232, 210, 0.08)',
  },
  meridianV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255, 232, 210, 0.08)',
  },
  bottomWatermark: {
    position: 'absolute',
    bottom: 28,
    color: 'rgba(255, 236, 218, 0.56)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2.2,
    textAlign: 'center',
  },
  center: { alignItems: 'center', paddingHorizontal: 12 },
  appIcon: { width: 84, height: 84, borderRadius: 20, marginBottom: 24 },
  wordmarkA: { color: '#FFF7F0', fontSize: 50, fontWeight: '900', letterSpacing: -1.6, fontFamily: Fonts.serifBold },
  taglineA: { marginTop: 10, color: '#FF8A57', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  sublineA: { marginTop: 8, color: 'rgba(255,240,228,0.8)', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  trackA: { marginTop: 24, width: 200, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255,232,210,0.16)' },
  fromBlock: { marginTop: 30, alignItems: 'center', gap: 6 },
  ytWrap: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  ytPill: { width: 50, height: 35, borderRadius: 10, backgroundColor: '#FF0000', alignItems: 'center', justifyContent: 'center' },
  // a CSS-style triangle: transparent top and bottom borders with a white left border
  ytPlay: {
    width: 0,
    height: 0,
    marginLeft: 4,
    borderTopWidth: 8,
    borderBottomWidth: 8,
    borderLeftWidth: 14,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#FFFFFF',
  },
  fromText: { color: 'rgba(255,240,228,0.9)', fontSize: 15, textAlign: 'center' },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.32,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 14,
  },
  photoWrap: {
    width: '100%',
    height: 210,
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  photoShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(18, 12, 8, 0.24)',
  },
  photoTopRow: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(20, 18, 16, 0.62)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  brandIcon: {
    width: 16,
    height: 16,
    borderRadius: 4,
  },
  brandChipText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  scoreBadge: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    backgroundColor: '#E8501A',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  scoreNum: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.7,
    lineHeight: 24,
  },
  scoreLbl: {
    color: '#FFEFE4',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  body: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 22,
    alignItems: 'center',
    gap: 6,
  },
  wordmark: {
    fontSize: 32,
    fontFamily: Fonts.serifBold,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  tagline: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  subline: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  progressTrack: {
    width: '100%',
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 12,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
});
