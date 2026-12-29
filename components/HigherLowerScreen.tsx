import { FLOAT_GAP, floatBox, screenCorners } from '../lib/floatBox';
import { HINGE_CLEAR, useLaptop } from '../lib/laptop';
import { Ionicons } from '../lib/SystemIcon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from '../lib/safeArea';
import { sharpHotelPhoto } from '../lib/bundledMedia';
import { sharpPhotoUri } from '../lib/collections';
import { celebrationBurst, lightImpact, mediumImpact, selectionTick, verdictFanfare } from '../lib/haptics';
import { HIGHER_LOWER_BEST_KEY, buildHigherLowerPool, offlineCards, pickNextCard, placeLine, type HLCard } from '../lib/higherLower';
import { t } from '../lib/i18n';
import { useOnline } from '../lib/network';
import { Text } from '../lib/TText';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { widgetPhotoUrl } from '../lib/widgetSync';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';

const ORANGE = '#E8501A';
const GREEN = '#22C55E';
const GREEN_INK = '#4ADE80';
const RED = '#EF4444';
const RED_INK = '#F87171';
const SLIDE_MS = 560;
const COUNT_MS = 1150;

type Phase = 'guess' | 'counting' | 'right' | 'wrong' | 'sliding' | 'over';
type Slot = { seq: number; card: HLCard };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

function prefetch(card: HLCard | null) {
  if (!card) return;
  try {
    const u = sharpPhotoUri(card.hotel.id) || widgetPhotoUrl(card.hotel);
    if (u) Image.prefetch(u).catch(() => {});
  } catch {
    // shown when it loads
  }
}

export default function HigherLowerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark } = useThemeColors();
  const { hotels } = useStayOdds();
  // on a plane (or with no internet) only hotels whose photo is inside the app are dealt; ?offline=1 comes from the flight's
  // card, because messaging Wi-Fi counts as online but loads no pictures
  const { offline } = useLocalSearchParams<{ offline?: string }>();
  const online = useOnline();
  const noNet = offline === '1' || !online;
  const pool = useMemo(() => {
    const saved = noNet ? offlineCards(hotels) : [];
    return saved.length >= 20 ? saved : buildHigherLowerPool(hotels);
  }, [hotels, noNet]);
  const win = useWindowDimensions();
  const [stage, setStage] = useState({ w: win.width, h: win.height });
  const onStageLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0 && (Math.abs(width - stage.w) > 0.5 || Math.abs(height - stage.h) > 0.5)) setStage({ w: width, h: height });
  };
  // side by side when the screen is wider than tall (iPad landscape, an open foldable), stacked when tall
  // half folded like a laptop: one hotel on each half, each in its own rounded box clear of the hinge
  const { on: laptop } = useLaptop({ rail: false });
  const wide = !laptop && stage.w >= stage.h;
  const pw = wide ? stage.w / 2 : stage.w;
  const ph = wide ? stage.h : stage.h / 2;
  const step = wide ? pw : ph;

  const [slots, setSlots] = useState<Slot[]>([]);
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>('guess');
  const [shown, setShown] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const bestAtStart = useRef(0);
  const recent = useRef<string[]>([]);
  const offset = useSharedValue(0);
  const badge = useSharedValue(1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const raf = useRef<number | null>(null);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      if (raf.current != null) cancelAnimationFrame(raf.current);
    },
    [],
  );

  useEffect(() => {
    AsyncStorage.getItem(HIGHER_LOWER_BEST_KEY)
      .then((v) => {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) setBest(n);
      })
      .catch(() => {});
  }, []);

  const remember = (c: HLCard | null) => {
    if (!c) return;
    recent.current = [c.hotel.id, ...recent.current.filter((x) => x !== c.hotel.id)].slice(0, 30);
  };

  const deal = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    recent.current = [];
    const a = pickNextCard(pool, null, []);
    remember(a);
    const b = a ? pickNextCard(pool, a, recent.current) : null;
    remember(b);
    if (!a || !b) return;
    prefetch(a);
    prefetch(b);
    offset.value = 0;
    badge.value = 1;
    setSlots([
      { seq: 0, card: a },
      { seq: 1, card: b },
    ]);
    setRound(0);
    setPhase('guess');
    setShown(null);
    setStreak(0);
    setNewBest(false);
    setBest((b0) => {
      bestAtStart.current = b0;
      return b0;
    });
  }, [pool, offset, badge]);

  // deal once the hotels have arrived
  const dealt = useRef(false);
  useEffect(() => {
    if (dealt.current || pool.length < 2) return;
    dealt.current = true;
    deal();
  }, [pool, deal]);

  const known = slots.find((s) => s.seq === round)?.card ?? null;
  const challenger = slots.find((s) => s.seq === round + 1)?.card ?? null;

  const onGuess = (g: 'higher' | 'lower') => {
    if (phase !== 'guess' || !known || !challenger) return;
    lightImpact();
    setPhase('counting');
    // the next hotel's photo starts loading while the number counts up
    const next = pickNextCard(pool, challenger, recent.current);
    prefetch(next);
    const target = challenger.score;
    const right = g === 'higher' ? target > known.score : target < known.score;
    const t0 = Date.now();
    let lastTick = -1;
    const tickFrame = () => {
      const p = clamp((Date.now() - t0) / COUNT_MS, 0, 1);
      const v = Math.round(target * easeOut(p));
      setShown(v);
      const tick = Math.floor(v / 10);
      if (tick !== lastTick && p < 1) {
        lastTick = tick;
        selectionTick();
      }
      if (p < 1) {
        raf.current = requestAnimationFrame(tickFrame);
        return;
      }
      raf.current = null;
      badge.value = withSequence(withTiming(0.6, { duration: 90 }), withSpring(1, { damping: 9, stiffness: 220 }));
      if (right) {
        const s = streak + 1;
        setStreak(s);
        setPhase('right');
        if (s > best) {
          setBest(s);
          AsyncStorage.setItem(HIGHER_LOWER_BEST_KEY, String(s)).catch(() => {});
        }
        // the moment an old record falls (and every fifth in a row) gets the bigger burst
        const beatRecord = s > bestAtStart.current && !newBest;
        if (beatRecord) setNewBest(true);
        if ((beatRecord && bestAtStart.current > 0) || s % 5 === 0) celebrationBurst();
        else verdictFanfare();
        later(() => {
          remember(next);
          const nextSeq = round + 2;
          setSlots((cur) => (next ? [...cur.filter((x) => x.seq >= round), { seq: nextSeq, card: next }] : cur));
          setPhase('sliding');
          later(() => {
            offset.value = withTiming(round + 1, { duration: SLIDE_MS });
            later(() => {
              setRound(round + 1);
              setSlots((cur) => cur.filter((x) => x.seq >= round + 1));
              setShown(null);
              badge.value = withSequence(withTiming(0.7, { duration: 1 }), withSpring(1, { damping: 10 }));
              setPhase(next ? 'guess' : 'over');
            }, SLIDE_MS + 20);
          }, 30);
        }, 1050);
      } else {
        setPhase('wrong');
        mediumImpact();
        later(() => setPhase('over'), 1500);
      }
    };
    raf.current = requestAnimationFrame(tickFrame);
  };

  const onShare = async () => {
    lightImpact();
    const message =
      streak === 1
        ? t('I got 1 in a row on StayOdds Higher or Lower. Can you beat it? https://stayodds.com')
        : t('I got {n} in a row on StayOdds Higher or Lower. Can you beat it? https://stayodds.com', { n: streak });
    try {
      await Share.share({ message });
    } catch {
      // closed
    }
  };

  const seeHotel = (id: string) => {
    lightImpact();
    router.push({ pathname: '/hotel/[id]', params: { id } });
  };

  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: badge.value }] }));
  const pageBg = isDark ? '#0E0B09' : '#1A1512';

  if (pool.length < 2 || !known) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: isDark ? '#141210' : '#F7F0E3' }]}>
        <ActivityIndicator color={ORANGE} />
        <Text style={[styles.loading, { color: isDark ? '#E9E1D8' : '#3A302A' }]}>{t('Shuffling the hotels...')}</Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.loadingClose} hitSlop={12}>
          <Text style={{ color: ORANGE, fontWeight: '700', fontSize: 16 }}>{t('Close')}</Text>
        </Pressable>
      </View>
    );
  }

  const resultTone = phase === 'right' ? 'right' : phase === 'wrong' || phase === 'over' ? 'wrong' : null;
  const badgeSize = clamp(Math.min(stage.w, stage.h) * 0.16, 62, 96);

  return (
    <View style={[styles.fill, { backgroundColor: pageBg }]} onLayout={onStageLayout}>
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        {slots.map((s) => {
          const role = s.seq === round ? 'known' : 'challenger';
          const isLive = s.seq === round + 1;
          return (
            <Panel
              key={s.seq}
              card={s.card}
              seq={s.seq}
              offset={offset}
              step={step}
              wide={wide}
              boxed={laptop}
              pw={pw}
              ph={ph}
              role={role}
              topInset={insets.top + 56}
              bottomInset={insets.bottom}
              rightInset={!wide || role === 'challenger' ? insets.right : 0}
              knownScore={known.score}
              revealed={isLive && phase !== 'guess' && phase !== 'sliding' ? shown : isLive && phase === 'sliding' ? s.card.score : null}
              tone={isLive ? (phase === 'sliding' ? 'right' : resultTone) : null}
              interactive={isLive && phase === 'guess'}
              onGuess={onGuess}
              onSee={seeHotel}
              canSee={role === 'known' || (isLive && phase !== 'guess' && phase !== 'counting')}
            />
          );
        })}
      </View>

      {/* the badge where the two photos meet */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.badge,
          {
            width: badgeSize,
            height: badgeSize,
            borderRadius: badgeSize / 2,
            left: laptop ? stage.w - badgeSize - 28 : stage.w / 2 - badgeSize / 2,
            top: laptop ? stage.h / 2 - HINGE_CLEAR - badgeSize - 18 : stage.h / 2 - badgeSize / 2,
            backgroundColor: phase === 'right' ? GREEN : phase === 'wrong' || phase === 'over' ? RED : ORANGE,
          },
          badgeStyle,
        ]}
      >
        {phase === 'right' ? (
          <Ionicons name="checkmark" size={badgeSize * 0.52} color="#fff" />
        ) : phase === 'wrong' || phase === 'over' ? (
          <Ionicons name="close" size={badgeSize * 0.52} color="#fff" />
        ) : (
          <Text style={[styles.badgeText, { fontSize: badgeSize * 0.3 }]}>VS</Text>
        )}
      </Animated.View>

      {/* top bar over the photos */}
      <View style={[styles.topBar, laptop ? { top: Math.max(insets.top + 6, HINGE_CLEAR + 12), left: insets.left + 26, right: insets.right + 26 } : { top: insets.top + 6, left: insets.left + 14, right: insets.right + 14 }]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => router.back()} style={styles.glassBtn} hitSlop={8}>
          <Ionicons name="close" size={22} color="#fff" />
        </Pressable>
        <View style={styles.titleWrap} pointerEvents="none">
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{t('Higher or Lower')}</Text>
        </View>
        <View style={styles.pills}>
          <View style={[styles.pill, { backgroundColor: ORANGE }]} accessibilityLabel={t('Streak {n}', { n: streak })}>
            <Ionicons name="flame" size={15} color="#fff" />
            <Text style={styles.pillText}>{streak}</Text>
          </View>
          <View style={[styles.pill, styles.pillGlass]} accessibilityLabel={t('Best {n}', { n: best })}>
            <Ionicons name="trophy" size={14} color="#FFD27A" />
            <Text style={styles.pillText}>{best}</Text>
          </View>
        </View>
      </View>

      {phase === 'over' ? (
        <GameOver
          streak={streak}
          best={best}
          newBest={newBest && streak > 0}
          known={known}
          challenger={challenger}
          isDark={isDark}
          onAgain={() => {
            lightImpact();
            deal();
          }}
          onShare={onShare}
          onClose={() => router.back()}
          bottomInset={insets.bottom}
          halves={laptop}
        />
      ) : null}
    </View>
  );
}

function Panel({
  card,
  seq,
  offset,
  step,
  wide,
  boxed,
  pw,
  ph,
  role,
  topInset,
  bottomInset,
  rightInset,
  knownScore,
  revealed,
  tone,
  interactive,
  onGuess,
  onSee,
  canSee,
}: {
  card: HLCard;
  seq: number;
  offset: SharedValue<number>;
  step: number;
  wide: boolean;
  boxed: boolean;
  pw: number;
  ph: number;
  role: 'known' | 'challenger';
  topInset: number;
  bottomInset: number;
  /** the folded Duo's clock column */
  rightInset: number;
  knownScore: number;
  revealed: number | null;
  tone: 'right' | 'wrong' | null;
  interactive: boolean;
  onGuess: (g: 'higher' | 'lower') => void;
  onSee: (id: string) => void;
  canSee: boolean;
}) {
  const h = card.hotel;
  const photo = useMemo(() => sharpHotelPhoto(h.id, h.thumbnail, sharpPhotoUri(h.id)), [h.id, h.thumbnail]);
  const pos = useAnimatedStyle(() => {
    const d = (seq - offset.value) * step;
    return { transform: wide ? [{ translateX: d }] : [{ translateY: d }] };
  });
  const base = Math.min(pw, ph * 1.15);
  // in a half screen of its own the number is a little smaller, so a two line name stays clear of the close button
  const numSize = clamp(base * (boxed ? 0.21 : 0.25), 56, 132);
  const nameSize = clamp(base * 0.072, 22, 40);
  const placeSize = clamp(base * 0.04, 15, 20);
  const plateH = clamp(base * 0.04, 14, 22);
  const padX = clamp(pw * 0.07, 20, 48);
  // stacked: the top photo keeps its words clear of the badge below it; the bottom one clear of the home bar
  const isTop = !wide && role === 'known';
  const padBottom = isTop && boxed ? 20 : isTop ? clamp(ph * 0.11, 44, 70) : bottomInset + clamp(ph * 0.06, 20, 40);
  const padTop = wide ? topInset : role === 'known' ? topInset : clamp(ph * 0.11, 44, 70);
  const showNumber = role === 'known' || revealed != null;
  const value = role === 'known' ? card.score : revealed ?? 0;
  const numColor = role === 'known' || !tone ? '#FFFFFF' : tone === 'right' ? GREEN_INK : RED_INK;
  const tint = tone === 'right' ? 'rgba(34,197,94,0.30)' : tone === 'wrong' ? 'rgba(239,68,68,0.34)' : null;
  const finished = revealed != null && revealed === card.score && tone != null;

  return (
    <Animated.View style={[styles.panel, { width: pw, height: ph }, pos]}>
      <View style={boxed ? { position: 'absolute', top: HINGE_CLEAR, bottom: HINGE_CLEAR, left: FLOAT_GAP, right: FLOAT_GAP + rightInset, ...floatBox, ...screenCorners(role === 'known' ? 'topLeft' : 'bottomLeft', !rightInset && (role === 'known' ? 'topRight' : 'bottomRight')) } : StyleSheet.absoluteFill}>
      <Image
        source={photo.source}
        placeholder={photo.placeholder}
        placeholderContentFit="cover"
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={250}
        cachePolicy="memory-disk"
        accessible={false}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundImage: boxed
              ? 'linear-gradient(to bottom, rgba(12,9,7,0.45) 0%, rgba(12,9,7,0.05) 20%, rgba(12,9,7,0.42) 38%, rgba(12,9,7,0.72) 72%, rgba(12,9,7,0.92) 100%)'
              : 'linear-gradient(to bottom, rgba(12,9,7,0.55) 0%, rgba(12,9,7,0.05) 26%, rgba(12,9,7,0.10) 46%, rgba(12,9,7,0.72) 78%, rgba(12,9,7,0.92) 100%)',
          } as object,
        ]}
      />
      {tint ? <Animated.View entering={FadeIn.duration(260)} pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} /> : null}

      <View style={[styles.panelBody, { paddingLeft: padX, paddingRight: Math.max(padX, rightInset + 14), paddingBottom: padBottom, paddingTop: padTop }]}>
        <View style={styles.headRow}>
          <BrandPlate brand={h.brand} hotelId={h.id} height={plateH} maxWidth={plateH * 6} />
          <View style={{ flex: 1 }} />
          {canSee ? (
            <Pressable accessibilityRole="link" accessibilityLabel={t('See hotel')} onPress={() => onSee(h.id)} style={styles.seeBtn} hitSlop={8}>
              <Text style={styles.seeText}>{t('See hotel')}</Text>
              <Ionicons name="chevron-forward" size={14} color="#fff" />
            </Pressable>
          ) : null}
        </View>
        <Text style={[styles.name, { fontSize: nameSize, lineHeight: nameSize * 1.12 }]} numberOfLines={2}>
          {h.name}
        </Text>
        <Text style={[styles.place, { fontSize: placeSize }]} numberOfLines={1}>
          {placeLine(h)}
        </Text>

        {showNumber ? (
          <View style={styles.scoreRow}>
            <Text
              style={[styles.num, { fontSize: numSize, lineHeight: numSize * 1.02, color: numColor }]}
              accessibilityLabel={t('StayOdds {n} per cent', { n: value })}
            >
              {value}
              <Text style={{ fontSize: numSize * 0.42, color: numColor }}>%</Text>
            </Text>
            <View style={{ marginLeft: 12, marginBottom: numSize * 0.14, gap: 6 }}>
              <Text style={[styles.label, { fontSize: clamp(numSize * 0.15, 12, 17) }]}>STAYODDS</Text>
              {finished && role === 'challenger' ? (
                <Animated.View entering={FadeInDown.duration(220)} style={[styles.verdict, { backgroundColor: tone === 'right' ? GREEN : RED }]}>
                  <Ionicons name={tone === 'right' ? 'checkmark' : 'close'} size={14} color="#fff" />
                  <Text style={styles.verdictText}>
                    {card.score > knownScore ? t('Higher') : t('Lower')}
                  </Text>
                </Animated.View>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={{ marginTop: clamp(base * 0.035, 12, 22) }}>
            <Text style={[styles.question, { fontSize: clamp(base * 0.045, 16, 22) }]}>
              {t('Higher or lower than {n}%?', { n: knownScore })}
            </Text>
            <View style={[styles.btnRow, { maxWidth: 520 }]}>
              <GuessButton label={t('Higher')} icon="arrow-up" primary onPress={() => onGuess('higher')} disabled={!interactive} big={base > 520} />
              <GuessButton label={t('Lower')} icon="arrow-down" onPress={() => onGuess('lower')} disabled={!interactive} big={base > 520} />
            </View>
          </View>
        )}
      </View>
      </View>
    </Animated.View>
  );
}

function GuessButton({ label, icon, primary, onPress, disabled, big }: { label: string; icon: 'arrow-up' | 'arrow-down'; primary?: boolean; onPress: () => void; disabled: boolean; big: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.guessBtn,
        { height: big ? 66 : 58 },
        primary ? { backgroundColor: ORANGE } : styles.guessGlass,
        pressed && { transform: [{ scale: 0.96 }], opacity: 0.92 },
      ]}
    >
      <Ionicons name={icon} size={big ? 24 : 21} color="#fff" />
      <Text style={[styles.guessText, { fontSize: big ? 21 : 19 }]}>{label}</Text>
    </Pressable>
  );
}

function GameOver({
  streak,
  best,
  newBest,
  known,
  challenger,
  isDark,
  onAgain,
  onShare,
  onClose,
  bottomInset,
  halves,
}: {
  streak: number;
  best: number;
  newBest: boolean;
  known: HLCard;
  challenger: HLCard | null;
  isDark: boolean;
  onAgain: () => void;
  onShare: () => void;
  onClose: () => void;
  bottomInset: number;
  /** half folded like a laptop: the result on the top half and the buttons on the lower one, so the fold cuts neither */
  halves: boolean;
}) {
  const card = isDark ? '#1E1C1A' : '#FFFFFF';
  const ink = isDark ? '#F4EEE8' : '#1B1714';
  const ink2 = isDark ? '#B5ABA1' : '#6B6257';
  const line = challenger
    ? t('{b} scores {x}%, {dir} than {a} at {y}%.', {
        b: challenger.hotel.name,
        x: challenger.score,
        dir: challenger.score > known.score ? t('higher') : t('lower'),
        a: known.hotel.name,
        y: known.score,
      })
    : t('You have seen every hotel in the deck.');
  const result = (
    <>
      <Text style={styles.overEyebrow}>{t('GAME OVER')}</Text>
      <Text style={[styles.overNum, { color: ORANGE }]}>{streak}</Text>
      <Text style={[styles.overSub, { color: ink }]}>{t('right in a row')}</Text>
      {newBest ? (
        <View style={styles.newBest}>
          <Ionicons name="trophy" size={15} color="#fff" />
          <Text style={styles.newBestText}>{t('New best!')}</Text>
        </View>
      ) : (
        <Text style={[styles.overBest, { color: ink2 }]}>{t('Your best: {n}', { n: best })}</Text>
      )}
    </>
  );
  const next = (
    <>
      <Text style={[styles.overLine, { color: ink2 }]}>{line}</Text>
      <Pressable accessibilityRole="button" onPress={onAgain} style={({ pressed }) => [styles.againBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}>
        <Ionicons name="refresh" size={20} color="#fff" />
        <Text style={styles.againText}>{t('Play again')}</Text>
      </Pressable>
      <View style={styles.overRow}>
        <Pressable accessibilityRole="button" onPress={onShare} style={[styles.ghostBtn, { borderColor: isDark ? '#3A3430' : '#E7DCC8' }]}>
          <Ionicons name="share-outline" size={18} color={ORANGE} />
          <Text style={[styles.ghostText, { color: ink }]}>{t('Share')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={[styles.ghostBtn, { borderColor: isDark ? '#3A3430' : '#E7DCC8' }]}>
          <Ionicons name="home-outline" size={18} color={ORANGE} />
          <Text style={[styles.ghostText, { color: ink }]}>{t('Done')}</Text>
        </Pressable>
      </View>
    </>
  );
  if (halves) {
    return (
      <Animated.View entering={FadeIn.duration(260)} style={[StyleSheet.absoluteFill, styles.overBackdrop, { padding: 0 }]}>
        <View style={styles.overHalf}><Animated.View entering={FadeInDown.springify().damping(16)} style={[styles.overCard, { backgroundColor: card }]}>{result}</Animated.View></View>
        <View style={[styles.overHalf, { paddingBottom: bottomInset }]}><Animated.View entering={FadeInDown.springify().damping(16)} style={[styles.overCard, { backgroundColor: card }]}>{next}</Animated.View></View>
      </Animated.View>
    );
  }
  return (
    <Animated.View entering={FadeIn.duration(260)} style={[StyleSheet.absoluteFill, styles.overBackdrop, { paddingBottom: bottomInset }]}>
      <Animated.View entering={FadeInDown.springify().damping(16)} style={[styles.overCard, { backgroundColor: card }]}>
        {result}
        {next}
      </Animated.View>
    </Animated.View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } };

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  loading: { fontSize: 17, fontWeight: '600' },
  loadingClose: { marginTop: 10, padding: 8 },
  panel: { position: 'absolute', left: 0, top: 0, overflow: 'hidden', backgroundColor: '#1A1512' },
  panelBody: { flex: 1, justifyContent: 'flex-end' },
  headRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  seeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  seeText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  name: { color: '#fff', fontWeight: '800', letterSpacing: -0.4, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8 },
  place: { color: 'rgba(255,255,255,0.86)', fontWeight: '600', marginTop: 4 },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 6 },
  num: { fontWeight: '900', letterSpacing: -2, fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 12 },
  label: { color: ORANGE, fontWeight: '900', letterSpacing: 1.6 },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  verdictText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  question: { color: '#fff', fontWeight: '700', marginBottom: 14 },
  btnRow: { flexDirection: 'row', gap: 12 },
  guessBtn: { flex: 1, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, ...shadow },
  guessGlass: { backgroundColor: 'rgba(255,255,255,0.20)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  guessText: { color: '#fff', fontWeight: '800' },
  badge: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#fff', ...shadow },
  badgeText: { color: '#fff', fontWeight: '900', letterSpacing: 0.5 },
  topBar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', height: 44 },
  glassBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,16,13,0.45)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  // in the row, so it can never run under the score pills (it did on the folded Duo, 26 Dec 2026)
  titleWrap: { flex: 1, minWidth: 0, paddingHorizontal: 10, alignItems: 'center' },
  title: { color: '#fff', fontSize: 17, fontWeight: '800', letterSpacing: 0.2, textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 8 },
  pills: { marginLeft: 'auto', flexDirection: 'row', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: 12, borderRadius: 17 },
  pillGlass: { backgroundColor: 'rgba(20,16,13,0.45)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
  pillText: { color: '#fff', fontWeight: '900', fontSize: 16, fontVariant: ['tabular-nums'] },
  overBackdrop: { backgroundColor: 'rgba(8,6,5,0.62)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  overHalf: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  overCard: { width: '100%', maxWidth: 440, borderRadius: 28, paddingHorizontal: 26, paddingTop: 26, paddingBottom: 22, alignItems: 'center', ...shadow },
  overEyebrow: { color: ORANGE, fontWeight: '900', letterSpacing: 2, fontSize: 14 },
  overNum: { fontSize: 112, lineHeight: 118, fontWeight: '900', letterSpacing: -3, fontVariant: ['tabular-nums'] },
  overSub: { fontSize: 19, fontWeight: '800', marginTop: -4 },
  overBest: { fontSize: 16, fontWeight: '600', marginTop: 10 },
  newBest: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, backgroundColor: ORANGE, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  newBestText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  overLine: { fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 14, marginBottom: 20 },
  againBtn: { alignSelf: 'stretch', height: 56, borderRadius: 999, backgroundColor: ORANGE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  againText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  overRow: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 10 },
  ghostBtn: { flex: 1, height: 50, borderRadius: 999, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ghostText: { fontSize: 16, fontWeight: '700' },
});
