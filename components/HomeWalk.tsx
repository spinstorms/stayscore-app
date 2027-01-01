import { router } from 'expo-router';
import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { boardCovers, onBoardCovers } from '../lib/flightBoard';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { flightWalkDone, flightWalkSeen, fullWalkDone, fullWalkSeen, measureSpot, onOpenFlightWalk, onOpenFullWalk, onOpenWalk, openFlightWalk, openFullWalk, openWalk, setGuideUp, walkDone, walkSeen, type WalkBox, type WalkSpot } from '../lib/homeWalk';
import { t } from '../lib/i18n';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { backToSimpleHome, visitFullHome } from '../lib/simpleHome';
import { useSafeAreaInsets } from '../lib/safeArea';
import { useSplashVisible } from '../lib/splashState';
import { Ionicons } from '../lib/SystemIcon';
import { useFootInPopUp } from '../lib/navButtons';
import { readMainUse } from '../lib/mainUse';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { FirstQuestion } from './FirstQuestion';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
type Step = { spot?: WalkSpot; round?: number; icon: Icon; title: string; body: string; rows?: { icon: Icon; title: string; body: string }[]; photo?: keyof typeof REGIONAL_PHOTO_ASSETS };

const STEPS: Step[] = [
  { spot: 'hotels', round: 28, icon: 'ribbon', title: 'One honest score for every hotel', body: 'From real guests, top critics and our own stays. See it before you book.' },
  { spot: 'flights', round: 28, icon: 'airplane', title: 'Follow any flight live', body: 'Gate, delays and landing time, even on the free messaging Wi-Fi on the plane. Follow family too.' },
  { spot: 'trips', round: 28, icon: 'briefcase', title: 'Your whole trip in one place', body: 'Hotels, flights and the weather at every stop, on one map. Past trips become stamps in your Passport.' },
  {
    icon: 'sparkles',
    title: 'Also worth a look',
    body: '',
    rows: [
      { icon: 'git-compare', title: 'Compare', body: 'Two or three side by side, with a clear winner' },
      { icon: 'partly-sunny', title: 'Weather', body: 'Where it is warm and dry in any month' },
      { icon: 'pricetags', title: 'Prices', body: 'The cheapest and most expensive weeks to go' },
      { icon: 'map', title: 'Map', body: 'Every hotel on one map' },
    ],
  },
  { spot: 'watch', round: 20, icon: 'logo-youtube', title: 'See it before you stay', body: 'Our films from the hotels we stayed in. It is on Home, on the main pages and on every hotel we have filmed.' },
  { spot: 'full', round: 24, icon: 'options', title: 'Quick or full, you choose', body: 'Every page starts in Quick view. Tap here for all the maps, prices and scores, and Quick view to come back.' },
];

/** The full pages (Oliver, 27 Dec 2026: "if you click on the full experience, it then opens a tour, just like with the simple version"). */
const FULL_STEPS: Step[] = [
  { spot: 'tabs', round: 23, icon: 'albums', title: 'Everything has its own tab', body: 'The orange one is where you are. Tap the others to see the rest of the page.' },
  {
    icon: 'business',
    title: 'What is in here',
    body: '',
    photo: 'maldives' as never,
    rows: [
      { icon: 'image', title: 'Hotels', body: 'Open one for its prices, weather, reviews and what is nearby' },
      { icon: 'briefcase', title: 'Trips', body: 'Every flight and stay in order, with costs, maps and tools' },
      { icon: 'airplane', title: 'Flights', body: 'Live map, family flights and your Passport' },
      { icon: 'stats-chart', title: 'Insights', body: 'Brands, prices and weather side by side' },
    ],
  },
  {
    icon: 'apps',
    title: 'It works outside the app too',
    body: '',
    rows: [
      { icon: 'apps', title: 'Widgets', body: 'Scores, trips and flights on your home screen' },
      { icon: 'notifications', title: 'Live flights', body: Platform.OS === 'ios' ? 'On your Lock Screen, and on your Apple Watch' : 'In your notifications, and on your watch' },
      { icon: 'sparkles', title: 'Ask', body: 'Type a question in the search, like quiet beach hotel in May' },
      { icon: 'share-social', title: 'Share', body: 'Send a flight or a trip to anyone, no app needed' },
    ],
  },
  { spot: 'quick', round: 16, icon: 'leaf', title: 'Want it simpler?', body: 'Tap Quick view for the calm page. You can switch back at any time.' },
];

const FLIGHT_STEPS: Step[] = [
  {
    icon: 'airplane',
    title: 'Your flight, top to bottom',
    body: '',
    rows: [
      { icon: 'navigate', title: 'Where the plane is', body: 'Height, speed, wind and which plane it is, live in the air' },
      { icon: 'storefront', title: 'Lounges and shops', body: 'Tap the link under each airport' },
      { icon: 'sunny', title: 'Best side to sit', body: 'And the weather where you land' },
      { icon: 'wifi', title: 'With no internet', body: 'The map, your trip and a game still work on the plane' },
    ],
  },
];
/** only on a phone that folds */
const FOLD_STEP: Step = {
  icon: 'laptop',
  title: 'Fold it for the flight board',
  body: 'Stop about halfway and hold still for a second.',
  photo: 'maldives' as never,
  rows: [
    { icon: 'laptop-outline', title: 'Like a laptop', body: 'Flights opens the flight board. Other pages split in two.' },
    { icon: 'triangle-outline', title: 'Like a tent', body: 'The flight board, from any page.' },
  ],
};
const FLIGHT_FOLD_STEPS = [...FLIGHT_STEPS, FOLD_STEP];
const DIM = 'rgba(8,10,20,0.74)';
const PAD = 6;

/** everything dark but a round-cornered window: four sides, and four corners cut from small rings (one huge border drew nothing on an iPad) */
function Dim({ x, y, w, h, r }: { x: number; y: number; w: number; h: number; r: number }) {
  const side = { position: 'absolute' as const, backgroundColor: DIM };
  const corner = (left: number, top: number, dx: number, dy: number) => (
    <View key={`${dx}${dy}`} style={{ position: 'absolute', left, top, width: r, height: r, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: dx ? -2 * r : -r, top: dy ? -2 * r : -r, width: 4 * r, height: 4 * r, borderRadius: 2 * r, borderWidth: r, borderColor: DIM }} />
    </View>
  );
  return (
    <>
      <View style={[side, { left: 0, right: 0, top: 0, height: Math.max(0, y) }]} />
      <View style={[side, { left: 0, right: 0, top: y + h, bottom: 0 }]} />
      <View style={[side, { left: 0, width: Math.max(0, x), top: y, height: h }]} />
      <View style={[side, { left: x + w, right: 0, top: y, height: h }]} />
      {corner(x, y, 0, 0)}
      {corner(x + w - r, y, 1, 0)}
      {corner(x, y + h - r, 0, 1)}
      {corner(x + w - r, y + h - r, 1, 1)}
    </>
  );
}

/** from the Guide or Settings: back to the simple Home, then the tour */
export function startWalk() {
  router.navigate('/' as never);
  backToSimpleHome();
  setTimeout(openWalk, 900);
}

/** from the Guide or Settings: the full Home, then its tour */
export function startFullWalk() {
  router.navigate('/' as never);
  visitFullHome();
  setTimeout(openFullWalk, 1100);
}

/** Lives on Home. Opens by itself once on the simple Home, and from the Guide. Somebody new is asked first what brings them here. */
export function HomeWalk({ ready }: { /** the simple Home is on screen with nothing over it */ ready: boolean }) {
  const [ask, setAsk] = useState<boolean | null>(null);
  useEffect(() => {
    let on = true;
    void Promise.all([walkSeen(), readMainUse()]).then(([was, use]) => { if (on) setAsk(!was && use == null && Platform.OS !== 'web'); });
    return () => { on = false; };
  }, []);
  if (ask == null) return null;
  return ask ? <FirstQuestion ready={ready} onDone={() => setAsk(false)} /> : <Walk ready={ready} steps={STEPS} seen={walkSeen} done={walkDone} onOpen={onOpenWalk} />;
}
/** Lives on every full page (FullTop). Opens by itself once, on the first one somebody sees. */
export const FullWalk = ({ ready }: { ready: boolean }) => <Walk ready={ready} steps={FULL_STEPS} seen={fullWalkSeen} done={fullWalkDone} onOpen={onOpenFullWalk} />;

/** Lives on Flights. `card`: a flight of your own is open there, so it may come up by itself. */
export function FlightWalk({ ready, card, folds }: { ready: boolean; card: boolean; folds: boolean }) {
  const seen = useCallback(async () => !card || flightWalkSeen(), [card]);
  return <Walk ready={ready} steps={folds ? FLIGHT_FOLD_STEPS : FLIGHT_STEPS} seen={seen} done={flightWalkDone} onOpen={onOpenFlightWalk} />;
}
/** from Settings */
export function startFlightWalk() {
  router.navigate('/flights' as never);
  setTimeout(openFlightWalk, 1100);
}

function Walk({ ready: pageReady, steps, seen, done, onOpen }: { ready: boolean; steps: Step[]; seen: () => Promise<boolean>; done: () => void; onOpen: (f: () => void) => () => void }) {
  const covered = useSyncExternalStore(onBoardCovers, boardCovers, boardCovers);
  const ready = pageReady && !covered;
  const { colors, isDark } = useThemeColors();
  useFootInPopUp(true, true); // the page is dimmed almost to black behind the tour
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const splash = useSplashVisible();
  const [step, setStep] = useState(-1);
  const up = step >= 0;
  useEffect(() => {
    if (!up) return;
    setGuideUp(true);
    return () => setGuideUp(false);
  }, [up]);
  const [box, setBox] = useState<WalkBox | null>(null);
  const [cardH, setCardH] = useState(230);

  // several full pages can be open at once: only the one on screen answers
  useEffect(() => (ready ? onOpen(() => setStep(0)) : undefined), [onOpen, ready]);
  useEffect(() => {
    if (!ready || splash || Platform.OS === 'web') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (!ready) setStep(-1);
      return undefined;
    }
    let on = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void seen().then((was) => {
      // once the cards have settled
      if (on && !was) timer = setTimeout(() => setStep((n) => (n < 0 ? 0 : n)), 1400);
    });
    return () => {
      on = false;
      if (timer) clearTimeout(timer);
    };
  }, [ready, splash, seen]);

  const now = step >= 0 ? steps[step] : null;
  const spot = now?.spot;
  // measured again when the phone turns, folds or opens
  useEffect(() => {
    if (step < 0) return undefined;
    let on = true;
    const read = () => void (spot ? measureSpot(spot) : Promise.resolve(null)).then((b) => on && setBox(b && b.y + b.h > 0 && b.y < height - 40 && b.x < width ? b : null));
    read();
    const again = setTimeout(read, 500);
    return () => {
      on = false;
      clearTimeout(again);
    };
  }, [step, spot, width, height]);

  const close = useCallback(() => {
    done();
    setStep(-1);
  }, [done]);
  // another page has opened over Home (a link, a widget): the tour waits for the next time Home is there
  if (!now || !ready) return null;
  const last = step === steps.length - 1;
  const next = () => {
    lightImpact();
    if (last) close();
    else setStep(step + 1);
  };

  // the card goes under the lit button, else over it, else beside it, else across its lower half
  const hole = spot ? box : null;
  const sideL = insets.left + 16;
  const sideR = insets.right + 16;
  const top = insets.top + 12;
  const bottom = height - insets.bottom - 12;
  let cw = Math.min(400, width - sideL - sideR);
  let left = sideL + (width - sideL - sideR - cw) / 2; // centred beside a folded Duo's clock column, never under it
  let y = Math.max(top, (height - cardH) / 2);
  if (hole) {
    left = Math.min(Math.max(sideL, hole.x + hole.w / 2 - cw / 2), width - sideR - cw);
    const gap = PAD + 12;
    const right = width - sideR - (hole.x + hole.w + gap);
    if (hole.y + hole.h + gap + cardH <= bottom) y = hole.y + hole.h + gap;
    else if (hole.y - gap - cardH >= top) y = hole.y - gap - cardH;
    else if (right >= 280 || hole.x - gap - sideL >= 280) {
      const onRight = right >= 280;
      cw = Math.min(400, onRight ? right : hole.x - gap - sideL);
      left = onRight ? hole.x + hole.w + gap : hole.x - gap - cw;
      y = Math.min(Math.max(top, hole.y + hole.h / 2 - cardH / 2), bottom - cardH);
    } else y = Math.max(top, bottom - cardH);
  }
  const line = isDark ? '#FF8B5E' : '#E8501A';

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']} onRequestClose={() => (step > 0 ? setStep(step - 1) : close())}>
      <Pressable style={StyleSheet.absoluteFill} onPress={next} accessible={false}>
        {hole ? (
          <>
            <Dim x={Math.round(hole.x - PAD)} y={Math.round(hole.y - PAD)} w={Math.round(hole.w + 2 * PAD)} h={Math.round(hole.h + 2 * PAD)} r={(now.round ?? 20) + PAD} />
            <View style={{ position: 'absolute', left: Math.round(hole.x - PAD), top: Math.round(hole.y - PAD), width: Math.round(hole.w + 2 * PAD), height: Math.round(hole.h + 2 * PAD), borderRadius: (now.round ?? 20) + PAD, borderWidth: 3, borderColor: '#FFFFFF' }} />
          </>
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: DIM }]} />
        )}
      </Pressable>
      <View
        accessibilityViewIsModal
        onLayout={(e) => setCardH(Math.round(e.nativeEvent.layout.height))}
        style={[st.card, { left, top: y, width: cw, maxHeight: bottom - top, backgroundColor: isDark ? '#231E1A' : '#FFFFFF' }]}
      >
        {now.rows ? <Image source={REGIONAL_PHOTO_ASSETS[now.photo ?? 'thailand'] ?? REGIONAL_PHOTO_ASSETS.thailand} style={st.photo} contentFit="cover" /> : null}
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, gap: 6 }} bounces={false}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[st.icon, { backgroundColor: now.spot === 'watch' ? '#DC2626' : '#E8501A' }]}>
              <Ionicons name={now.icon} size={19} color="#FFFFFF" />
            </View>
            <Text style={{ flex: 1, fontSize: 21, lineHeight: 26, fontWeight: '900', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3} accessibilityRole="header">{t(now.title)}</Text>
          </View>
          {now.body ? <Text style={{ fontSize: 17, lineHeight: 23, fontWeight: '500', color: colors.inkSecondary }} maxFontSizeMultiplier={1.4}>{t(now.body)}</Text> : null}
          {now.rows?.map((r) => (
            <View key={r.title} style={{ flexDirection: 'row', gap: 12, paddingTop: 8 }}>
              <Ionicons name={r.icon} size={22} color={line} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{t(r.title)}</Text>
                <Text style={{ fontSize: 15.5, lineHeight: 21, color: colors.inkSecondary }} maxFontSizeMultiplier={1.4}>{t(r.body)}</Text>
              </View>
            </View>
          ))}
          {last ? (
            <Pressable
              onPress={() => {
                lightImpact();
                close();
                setTimeout(() => router.push('/features' as never), Platform.OS === 'ios' ? 450 : 150);
              }}
              hitSlop={8}
              accessibilityRole="button"
              style={{ paddingTop: 6 }}
            >
              <Text style={{ fontSize: 16, fontWeight: '800', color: line }} maxFontSizeMultiplier={1.3}>{t('Everything StayOdds can do')}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingLeft: 20 }}>
          <View style={{ flex: 1, flexDirection: 'row', gap: 5 }} accessible accessibilityLabel={`${step + 1} / ${steps.length}`}>
            {steps.map((x, i) => (
              <View key={x.title} style={{ width: i === step ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: i === step ? '#E8501A' : isDark ? '#4A3F37' : '#E6D6C5' }} />
            ))}
          </View>
          {last ? null : (
            <Pressable onPress={() => { lightImpact(); close(); }} hitSlop={12} accessibilityRole="button">
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.inkSecondary }} maxFontSizeMultiplier={1.3}>{t('Skip')}</Text>
            </Pressable>
          )}
          <PressableBounce scaleTo={0.95} onPress={next} accessibilityRole="button" style={st.next}>
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{t(last ? 'Done' : 'Next')}</Text>
          </PressableBounce>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  card: { position: 'absolute', borderRadius: 26, overflow: 'hidden' },
  photo: { width: '100%', height: 116 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  next: { minHeight: 44, borderRadius: 22, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C2410C' },
});
