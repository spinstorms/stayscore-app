import { readReduceMotion } from '../lib/reduceMotion';
import { fmtNum } from '../lib/format';
import { useSafeAreaInsets } from '../lib/safeArea';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { markSplash, setSplashVisible } from '../lib/splashState';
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
import { ScoreRing } from './ScoreRing';
import { Image as ExpoImage } from 'expo-image';
import { readMainUse, useMainUse } from '../lib/mainUse';
import { rememberSplashHotels, splashPhoto, takeSplashHotel, type SplashHotel } from '../lib/splashPick';

// the fade scales with the photo's height (e = where the photo ends, as a share of the screen; 0.7 on tall phones)
const splashFade = (e: number) => {
  const p = (x: number) => `${Math.round(x * e * 100)}%`;
  return `linear-gradient(to bottom, rgba(11,23,32,0.45) 0%, rgba(11,23,32,0) ${p(0.2)}, rgba(11,23,32,0) ${p(0.486)}, rgba(11,23,32,0.35) ${p(0.657)}, rgba(11,23,32,0.8) ${p(0.786)}, rgba(11,23,32,1) ${p(0.9)}, rgba(11,23,32,1) 100%)`;
};
const HERO_IMG = require('../assets/images/hero/maldives.jpg');
const APP_ICON = require('../assets/images/icon-main.png');

const subtitlesFor = (count: number) => [
  count ? `${fmtNum(count)} luxury hotels · Real guest odds` : 'Luxury hotels · Real guest odds',
  'No paid rankings · Guests and critics side by side',
  'Weather, dining and guest reviews in one place',
];

const FLIGHT_LINES = ['Follow any flight live', 'Gate, delays and landing time'];

/**
 * Editorial ShareCardV2 launch overlay displayed on cold app start while hotel
 * data hydrates. Uses bundled local photography + smooth spring/fade exit so
 * the app opens with magazine polish instead of a blank spinner.
 */
export function StayOddsSplashOverlay() {
  const { hotels } = useStayOdds();
  // somebody who came for flights gets no hotel at every opening (Oliver, 1 Jan 2027; lib/mainUse.ts)
  const flightsOnly = useMainUse() === 'flights';
  const SUBTITLES = flightsOnly ? FLIGHT_LINES : subtitlesFor(hotels.length);
  const { isDark } = useThemeColors();
  const [mounted, setMounted] = useState(true);
  const [minBeatDone, setMinBeatDone] = useState(false);
  const [hardCapDone, setHardCapDone] = useState(false);
  const [lineIdx, setLineIdx] = useState(0);
  // "Tonight's score" (Oliver 17 Dec 2026): a different top-scoring hotel on every launch; undefined = still reading
  const [pick, setPick] = useState<SplashHotel | null | undefined>(undefined);
  const [skipped, setSkipped] = useState(false);
  const [ringVal, setRingVal] = useState(0);
  const photoZoom = useRef(new Animated.Value(1.1)).current;
  const words = useRef(new Animated.Value(0)).current;
  const { width: winW, height: winH } = useWindowDimensions();
  // the footnote clears the home indicator / Android's navigation bar, with room to spare (Oliver 18 Dec, Pixel)
  const safeBottom = useSafeAreaInsets().bottom;
  // photo height follows the room the panel needs (see the spacer below)
  const splashTop = Math.round(Math.max(winH * 0.34, Math.min(winH * 0.6, winH - 380 - safeBottom)));
  const splashPhotoH = Math.min(winH, splashTop + Math.round(winH * 0.1));
  useEffect(() => {
    let on = true;
    void readMainUse().then((use) => (use === 'flights' ? null : takeSplashHotel())).then((p) => on && setPick(p));
    const id = setTimeout(() => on && setPick((cur) => (cur === undefined ? null : cur)), 400);
    return () => {
      on = false;
      clearTimeout(id);
    };
  }, []);
  // ready for the next launch: save today's list once the data is in
  useEffect(() => {
    if (hotels.length) rememberSplashHotels(hotels);
  }, [hotels]);
  // the animation and its timers wait until the native key splash has gone, so the overlay is actually seen (QA 12
  // Dec 2026: it ran behind the held native splash and everything faded out together)
  const [live, setLive] = useState(false);
  const goLive = useRef(() => {
    void hideNativeSplash().then(() => {
      setLive(true);
      markSplash('keyGone');
    });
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
    readReduceMotion()
      .then((r) => { if (!r) pulseLoop.start(); })
      .catch(() => pulseLoop.start());

    // a hotel to look at stays a little longer (tap to skip); the plain brand screen keeps its short beat
    const withHotel = Boolean(pick);
    const beatTimer = setTimeout(() => setMinBeatDone(true), withHotel ? 1900 : 850);
    const capTimer = setTimeout(() => setHardCapDone(true), withHotel ? 3400 : 2600);
    if (pick) {
      readReduceMotion()
        .catch(() => false)
        .then((still) => {
          if (still) {
            photoZoom.setValue(1);
            words.setValue(1);
            setRingVal(pick.odds);
            return;
          }
          Animated.timing(photoZoom, { toValue: 1, duration: 2600, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
          Animated.timing(words, { toValue: 1, duration: 520, delay: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
          const ring = new Animated.Value(0);
          const sub = ring.addListener(({ value }) => setRingVal(Math.round(value)));
          Animated.timing(ring, { toValue: pick.odds, duration: 1100, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => ring.removeListener(sub));
        });
    }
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
  }, [live, scale, progress, pulse, pick, photoZoom, words]);

  const ready = (hotels.length > 0 && (minBeatDone || skipped)) || hardCapDone;

  // the screens behind keep a light status bar on the navy splash until it goes (lib/splashState)
  useEffect(() => {
    setSplashVisible(!ready);
    if (ready) markSplash('leaving');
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

      {pick ? (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setSkipped(true)}
          accessibilityRole="button"
          accessibilityLabel={`${t('{name}, {n} percent StayOdds.', { name: pick.name, n: pick.odds })} ${t('Tap to continue')}`}
        >
          {/* the photo fills the top and melts into the navy page through one smooth gradient */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { bottom: winH - splashPhotoH, overflow: 'hidden' }]}>
            <Animated.View style={{ position: 'absolute', top: 0, left: 0, width: winW, height: splashPhotoH, transform: [{ scale: photoZoom }] }}>
              {/* the bundled photo shows at once; the full-size original (fetched on the last launch) takes over so it is
                  sharp on big screens like the 13" iPad Pro */}
              <ExpoImage
                source={pick.big ? { uri: pick.big } : splashPhoto(pick.id)}
                placeholder={pick.big ? splashPhoto(pick.id) : undefined}
                placeholderContentFit="cover"
                contentFit="cover"
                cachePolicy="disk"
                transition={180}
                style={StyleSheet.absoluteFill}
                accessible={false}
              />
            </Animated.View>
          </View>
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundImage: splashFade(splashPhotoH / Math.max(1, winH)),
                experimental_backgroundImage: splashFade(splashPhotoH / Math.max(1, winH)),
              } as never,
            ]}
          />
          <Text style={styles.hotelWordmark}>
            StayOdds<Text style={{ color: sc.orange }}>.</Text>
          </Text>
          {/* the photo takes 60% of the height on tall phones; on short wide screens (iPhone Duo open, iPad and Android
              tablets in landscape) it shrinks so the panel's ~380 pt (ring, name, chips, bar, footnote) always fits
              (Oliver 18 Dec: the footnote ran off the bottom on the Duo) */}
          <View style={{ height: splashTop }} />
          <View style={[styles.hotelPanel, { paddingBottom: Math.max(safeBottom, 16) + 34 }]}>
            <View style={{ marginTop: -70 }}>
              <ScoreRing value={ringVal} size={124} thickness={11} color={sc.orange} track="rgba(255,255,255,0.18)" fill="#0B1720" textColor="#FFFFFF" />
            </View>
            <Animated.View style={{ alignItems: 'center', opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
              <Text style={styles.hotelKicker}>{t('TOP SCORE TODAY')}</Text>
              <Text style={styles.hotelName} numberOfLines={2}>{pick.name}</Text>
              {pick.place ? <Text style={styles.hotelPlace} numberOfLines={1}>{pick.place}</Text> : null}
              <View style={styles.chipRow}>
                <View style={styles.chip}><Text style={styles.chipText}>{t('Guest reviews')}</Text></View>
                {pick.critics ? <View style={styles.chip}><Text style={styles.chipText}>{t('Critics')}</Text></View> : null}
                {pick.stayed ? <View style={[styles.chip, { backgroundColor: sc.orange, borderColor: sc.orange }]}><Text style={styles.chipText}>{t('We stayed here')}</Text></View> : null}
              </View>
            </Animated.View>
            <View style={{ flex: 1 }} />
            <View style={styles.trackA}>
              <Animated.View style={[styles.progressFill, { width: barWidth, backgroundColor: sc.orange }]} />
            </View>
            <Text style={styles.hotelFoot}>{t('A different hotel every time you open StayOdds')}</Text>
          </View>
        </Pressable>
      ) : pick === undefined ? null : (
      <>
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
      </>
      )}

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
  hotelWordmark: { position: 'absolute', left: 24, top: 64, color: '#FFFFFF', fontSize: 24, fontWeight: '900', letterSpacing: -0.6, fontFamily: Fonts.serifBold },
  hotelPanel: { flex: 1, alignItems: 'center', paddingHorizontal: 26, paddingBottom: 40, gap: 12 },
  hotelKicker: { color: '#FF8A57', fontSize: 12, fontWeight: '800', letterSpacing: 1.6 },
  hotelName: { marginTop: 6, color: '#FFFFFF', fontSize: 28, fontWeight: '900', textAlign: 'center', letterSpacing: -0.4 },
  hotelPlace: { marginTop: 4, color: 'rgba(255,240,228,0.75)', fontSize: 15, textAlign: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 14 },
  chip: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  hotelFoot: { color: 'rgba(255,240,228,0.6)', fontSize: 12, textAlign: 'center' },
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
