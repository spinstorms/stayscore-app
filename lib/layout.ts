import { requireOptionalNativeModule } from 'expo';
import { addHingeListener, getHinge, type Hinge } from 'expo-hinge';
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { angleMoved, hingeWait } from './columns';
import { Dimensions, Platform, useWindowDimensions, type LayoutChangeEvent, View } from 'react-native';
import { useSafeAreaInsets } from './safeArea';

export type FoldablePosture = 'tabletop' | 'book' | 'flat' | 'closed' | 'standard';
export type VerticalBarEdge = 'left' | 'right' | null;

/** Android foldables whose inner screen is landscape-first (hinge vertical when wider than tall), like the iPhone Duo. */
const ANDROID_LANDSCAPE_FIRST_FOLD =
  Platform.OS === 'android' && /^pixel fold$/i.test(String((Platform.constants as { Model?: string }).Model ?? '').trim());

// ---------------------------------------------------------------------------------------------------------------
// Which way the hinge runs, from gravity (Oliver's real iPhone Duo, 12 Dec): stood up as a tent the Duo reports exactly
// what a book fold reports (partially open, angle under 180, window still landscape, and with rotation lock the window
// never turns), so the hinge reading and the window size can't tell a tent from a book. Gravity can: the part of gravity
// that lies ALONG the hinge axis doesn't depend on the fold angle or on which half holds the sensor.
//   held like a book (hinge upright)        -> gravity mostly along the hinge  -> 'book' (trip journal)
//   tent / tabletop / laptop (hinge level)  -> gravity mostly across the hinge -> 'tabletop' (boards)
// iPhone Duo: Core Motion axes are fixed to the hardware in the closed phone's portrait frame (cover screen 1398x2034,
// nativeOrientation 0; the inner panel is mounted at 270, so open it is landscape with the hinge upright, along device y).
// So the hinge is the device y axis, whatever the interface orientation or rotation lock.
// Android: sensor axes follow the default display's natural orientation and expo-sensors gives the display rotation, so the
// reading is turned into screen axes and the hinge taken from the window shape (landscape-first folds like the first Pixel
// Fold: hinge upright when wider than tall; portrait-first Galaxy Z Fold / Pixel 9-10 Pro Fold: upright when taller).
// ---------------------------------------------------------------------------------------------------------------

/** 'none': this build has no motion module (before 1.3.9); 'unavailable': no motion sensor (simulator); 'pending': waiting. */
export type GravityState =
  | { kind: 'none' | 'unavailable' | 'pending' }
  | { kind: 'reading'; x: number; y: number; z: number; orientation: number };

type DeviceMotionLike = {
  isAvailableAsync(): Promise<boolean>;
  setUpdateInterval(ms: number): void;
  addListener(cb: (m: { accelerationIncludingGravity?: { x: number; y: number; z: number } | null; orientation?: number }) => void): { remove(): void };
};

let motionModule: DeviceMotionLike | null | undefined;
function deviceMotion(): DeviceMotionLike | null {
  if (motionModule !== undefined) return motionModule;
  motionModule = null;
  if (Platform.OS === 'web') return null;
  try {
    // 1.3.8 and older have no expo-sensors native code, and the same JS reaches them by OTA: only load it when it's there
    // (expo-sensors' index needs every sensor's native module, so requiring it on an old build would throw).
    if (!requireOptionalNativeModule('ExponentDeviceMotion')) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    motionModule = (require('expo-sensors') as { DeviceMotion: DeviceMotionLike }).DeviceMotion;
  } catch {
    motionModule = null;
  }
  return motionModule;
}

let gravity: GravityState = { kind: 'pending' };
/** hinge upright (book) / level (tent, tabletop) from the latest reading, with hysteresis; null = no reading yet */
let hingeUpright: boolean | null = null;
const rawListeners = new Set<(g: GravityState) => void>();
const axisListeners = new Set<() => void>();
let users = 0;
let gravitySub: { remove(): void } | null = null;
let gravityStarting = false;
let lastRawEmit = 0;

function setGravity(g: GravityState, force = false) {
  // book above 0.6 g along the hinge, tent/tabletop below 0.4 g, in between keep the last answer
  const { width, height } = Dimensions.get('window');
  const along = gravityAlongHinge(g, width > height);
  const kindChanged = g.kind !== gravity.kind;
  let next = hingeUpright;
  if (along == null) next = g.kind === 'reading' ? hingeUpright : null;
  else if (along > 0.6) next = true;
  else if (along < 0.4) next = false;
  gravity = g;
  if (next !== hingeUpright || kindChanged) {
    hingeUpright = next;
    axisListeners.forEach((l) => l());
  }
  const now = Date.now();
  if (!force && now - lastRawEmit < 300) return;
  lastRawEmit = now;
  rawListeners.forEach((l) => l(g));
}

function startGravity() {
  if (gravitySub || gravityStarting) return;
  const dm = deviceMotion();
  if (!dm) {
    if (gravity.kind !== 'none') setGravity({ kind: 'none' }, true);
    return;
  }
  gravityStarting = true;
  dm.isAvailableAsync()
    .then((ok) => {
      gravityStarting = false;
      if (!ok) return setGravity({ kind: 'unavailable' }, true);
      if (!users || gravitySub) return;
      dm.setUpdateInterval(250);
      gravitySub = dm.addListener((m) => {
        const a = m.accelerationIncludingGravity;
        if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z)) return;
        setGravity({ kind: 'reading', x: a.x / 9.81, y: a.y / 9.81, z: a.z / 9.81, orientation: m.orientation ?? 0 }, gravity.kind !== 'reading');
      });
    })
    .catch(() => {
      gravityStarting = false;
      setGravity({ kind: 'unavailable' }, true);
    });
}

function stopGravity() {
  gravitySub?.remove();
  gravitySub = null;
  if (gravity.kind === 'reading') setGravity({ kind: 'pending' }, true);
}

/** Keeps the motion sensor running while `active` (a hinge that isn't shut); phones without a hinge never start it. */
function useGravityUser(active: boolean) {
  useEffect(() => {
    if (!active) return;
    users += 1;
    startGravity();
    return () => {
      users -= 1;
      if (!users) stopGravity();
    };
  }, [active]);
}

/** true = hinge upright (book), false = level (tent / tabletop), null = no gravity reading. Re-renders only when it flips. */
function useHingeUpright(active: boolean): boolean | null {
  useGravityUser(active);
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((x) => x + 1);
    axisListeners.add(l);
    return () => {
      axisListeners.delete(l);
    };
  }, []);
  return active ? hingeUpright : null;
}

/** Live gravity reading in g (about 3 a second), for the tent hint's readout. */
export function useHingeGravity(active: boolean): GravityState {
  useGravityUser(active);
  const [g, setG] = useState<GravityState>(gravity);
  useEffect(() => {
    rawListeners.add(setG);
    setG(gravity);
    return () => {
      rawListeners.delete(setG);
    };
  }, []);
  return g;
}

/** How the hook decided, for the readout and TentFlightView: gravity, the window shape, or nothing to go on yet. */
export function gravityKind(): GravityState['kind'] {
  return gravity.kind;
}
/**
 * Share of gravity along the hinge axis, 0 (hinge level: tent / tabletop) to 1 (hinge upright: book), or null with no
 * reading. `wide` = window wider than tall (Android needs it to place the hinge on screen).
 */
export function gravityAlongHinge(g: GravityState, wide: boolean): number | null {
  if (g.kind !== 'reading') return null;
  const mag = Math.hypot(g.x, g.y, g.z);
  if (mag < 0.5) return null; // falling / thrown: no sensible reading
  let along: number;
  if (Platform.OS === 'ios') {
    along = g.y;
  } else {
    // device axes -> screen axes (90/-90 swap x and y; signs don't matter for the share)
    const quarter = Math.abs(g.orientation) === 90;
    const sx = quarter ? g.y : g.x;
    const sy = quarter ? g.x : g.y;
    const upright = ANDROID_LANDSCAPE_FIRST_FOLD ? wide : !wide; // hinge runs down the screen (screen y)
    along = upright ? sy : sx;
  }
  return Math.min(1, Math.abs(along) / mag);
}

/**
 * Is the hinge shut? A real iPhone Duo (Oliver's screen recording, 12 Dec 15:06) reports status "closed" while the angle
 * reads 20, 42, 65 and 97 degrees, so the status alone kept every fold "closed" and the boards never opened. When the
 * angle is known it decides (shut under 10 degrees); the status is only used when there is no angle.
 */
export function hingeIsShut(h: { angle?: number; status?: string } | null | undefined): boolean {
  if (!h) return true;
  if (typeof h.angle === 'number' && h.angle > 0) return h.angle < 10;
  return h.status === 'closed';
}

/** 40pt clearance band around the horizontal/vertical fold hinge so controls never sit on the crease. */
export const FOLD_DIVISION_BAND = 40;

// ---------------------------------------------------------------------------------------------------------------
// The hinge for LAYOUT (Oliver's Duo, 23 Dec: "takes a few seconds to realise it's an open display and then redraws").
// The hinge reports every degree or so. expo-hinge's useHinge redrew every screen that asks for the posture on each
// report: Home redrew in full about 19 times during one unfold, and the new screen size waited its turn behind them.
// Layout only cares when the angle passes one of the limits used below, so screens hear about those moments only.
// The angle in the value is the one at the last such moment: for the live angle use expo-hinge's useHinge.
// ---------------------------------------------------------------------------------------------------------------
type DirectedHinge = Hinge & { orientation?: string | null };
/** every angle test in this file and its users; if you compare hinge.angle with a new limit, add it here */
function hingeKey(h: DirectedHinge | null): string {
  if (!h) return 'none';
  const a = h.angle;
  // under 15 degrees is 'closed' whatever the exact angle; 150 / 160 are Android's tabletop limits
  const past = [a > 0 && h.status !== 'closed', a >= 15, a > 170, a > 176, a > 190, ...(Platform.OS === 'android' ? [a > 150, a > 160] : [])];
  return `${h.status}|${h.orientation ?? ''}|${past.map(Number).join('')}`;
}
function readHinge(): Hinge | null {
  try {
    return getHinge();
  } catch {
    return null;
  }
}
let layoutHinge: Hinge | null | undefined;
let layoutHingeOn = false;
const layoutHingeListeners = new Set<() => void>();
/** when the hinge last moved by more than 2 degrees: a pose only counts once the phone is held still in it */
let hingeRestAngle = 0;
let hingeMovedAt = 0;
function noteHinge(h: Hinge | null) {
  if (h && Math.abs(h.angle - hingeRestAngle) > 2) {
    hingeRestAngle = h.angle;
    hingeMovedAt = Date.now();
  }
  // a phone held half open wobbles over a limit again and again, and every crossing redrew every tab, hidden ones too
  // (Oliver's Duo, 26 Dec 2026: Compare stuttered, then ran out of memory). The first change shows at once; more within
  // the next second and a half wait until the hinge has settled.
  // Only a real change of position starts the wait again: the sensor itself never goes quiet.
  const same = hingeTimer != null && hingeKey(h) === hingeKey(hingeNext);
  hingeNext = h;
  if (same) return;
  if (hingeTimer) clearTimeout(hingeTimer);
  hingeTimer = null;
  if (layoutHinge !== undefined && hingeKey(h) === hingeKey(layoutHinge)) return;
  const wait = hingeWait(Date.now() - hingeShownAt);
  if (layoutHinge === undefined || !wait) return showHinge();
  hingeTimer = setTimeout(showHinge, wait);
}
let hingeNext: Hinge | null = null;
let hingeTimer: ReturnType<typeof setTimeout> | null = null;
let hingeShownAt = 0;
function showHinge() {
  hingeTimer = null;
  hingeShownAt = Date.now();
  layoutHinge = hingeNext;
  layoutHingeListeners.forEach((l) => l());
}
function subscribeLayoutHinge(l: () => void) {
  layoutHingeListeners.add(l);
  if (!layoutHingeOn) {
    layoutHingeOn = true;
    addHingeListener((e) => noteHinge(e.hinge));
    noteHinge(readHinge()); // it may have moved between the first draw and now
  }
  return () => {
    layoutHingeListeners.delete(l);
  };
}
function layoutHingeNow(): Hinge | null {
  if (layoutHinge === undefined) layoutHinge = readHinge();
  return layoutHinge;
}
function useLayoutHinge(): Hinge | null {
  return useSyncExternalStore(subscribeLayoutHinge, layoutHingeNow, layoutHingeNow);
}

/**
 * Unified foldable & iPhone Duo posture hook powered by `expo-hinge` (iOS 27.1+ UIHingeInteraction
 * & Android Jetpack WindowManager FoldingFeature) + `react-native-safe-area-context`.
 */
export function useFoldablePosture(): {
  hinge: Hinge | null;
  posture: FoldablePosture;
  /** which way the hinge runs, from gravity: 'upright' (book), 'level' (tent / tabletop), null = no reading */
  hingeAxis: 'upright' | 'level' | null;
  /** where gravity stands: 'reading', 'pending', 'none' (build without the motion module), 'unavailable' (simulator) */
  gravitySource: GravityState['kind'];
  isTabletop: boolean;
  isBook: boolean;
  isUnfolded: boolean;
  foldGap: number;
  verticalBarEdge: VerticalBarEdge;
  safeEdges: { top: number; bottom: number; left: number; right: number };
} {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hinge = useLayoutHinge();

  const verticalBarEdge: VerticalBarEdge =
    insets.left > 40 ? 'left' : insets.right > 40 ? 'right' : null;

  // Half-open needs a real fold, with a band between "fold" and "flat" so a phone held nearly flat doesn't flick
  // between layouts as the angle wobbles (Oliver 11 Dec: a tiny fold flashed the book journal on and off).
  // Enter half-open at 170 degrees or less, leave it only above 176 (was 150/165; a shallow tent never counted, 12 Dec).
  const wasPartial = useRef(false);
  const knownAngle = hinge != null && typeof hinge.angle === 'number' && hinge.angle > 0;
  let partialNow = false;
  if (hinge && !hingeIsShut(hinge)) {
    // The system's own status wins (a real Duo can report partiallyOpen while the angle reading lags, Oliver 11 Dec:
    // folding stopped working when only the angle was trusted). The angle adds a fold the status doesn't call
    // partiallyOpen (fullyOpen or unknown on a shallow tent, 12 Dec): anything from 15 to 170 degrees (held until 176, so
    // a phone opened almost flat doesn't flick between layouts), or folded back past flat (over 190, either way round).
    partialNow =
      hinge.status === 'partiallyOpen' ||
      (knownAngle && ((hinge.angle >= 15 && hinge.angle <= (wasPartial.current ? 176 : 170)) || hinge.angle > 190));
  }
  wasPartial.current = partialNow;
  // gravity decides tent vs book (see gravityAlongHinge); the sensor only runs while a hinge is open
  const upright = useHingeUpright(Boolean(hinge && !hingeIsShut(hinge)));
  // Android (build 1.5.9+, patched expo-hinge): Google's own fold direction from Jetpack WindowManager, as its
  // fold-aware guide defines the postures: half open + hinge across the window = tabletop, down the window = book. It
  // replaces the gravity guess (which read a phone held open and tilted back as a tabletop, Oliver 21 Dec). Older
  // builds send no direction and keep the gravity reading.
  const googleDir = Platform.OS === 'android' ? (hinge as (Hinge & { orientation?: string | null }) | null)?.orientation : null;
  const hingeAxis: 'upright' | 'level' | null =
    googleDir === 'vertical' ? 'upright' : googleDir === 'horizontal' ? 'level' : upright == null ? null : upright ? 'upright' : 'level';

  let posture: FoldablePosture = 'standard';
  if (hinge) {
    const partial = partialNow;
    if (hingeIsShut(hinge) || (knownAngle && hinge.angle < 15)) {
      posture = 'closed';
    } else if (partial && hingeAxis) {
      // Gravity knows which way the hinge runs, whatever the window does (rotation lock keeps a tent landscape).
      posture = hingeAxis === 'upright' ? 'book' : 'tabletop';
    } else if (partial) {
      // No gravity reading (simulator, a build before 1.3.9): go by the window.
      // On book-style foldables (iPhone Duo, Galaxy Z Fold, Pixel Fold), the hinge runs
      // VERTICALLY in wide landscape/book orientation (width >= height -> book mode) and
      // HORIZONTALLY only when rotated sideways into laptop/clamshell pose (height > width -> tabletop).
      posture = height > width ? 'tabletop' : 'book';
      // Android (12 Dec): the inner screen of a Galaxy Z Fold or Pixel 9/10 Pro Fold is portrait-first, so its hinge runs
      // DOWN the screen when it is taller than wide (held like a book) and ACROSS it when turned sideways (laptop /
      // tabletop). Only the first Pixel Fold is landscape-first like the Duo. expo-hinge doesn't say which way the fold
      // runs, so go by the model. Without this a Pixel Fold held like a book got the tent boards and never the journal.
      if (Platform.OS === 'android' && !ANDROID_LANDSCAPE_FIRST_FOLD) posture = width > height ? 'tabletop' : 'book';
    } else if (width >= 600) {
      posture = 'flat';
    }
  }
  // Android (Oliver 21 Dec, real Fold): Android calls ANY fold that isn't flat "half opened", and a phone held open in
  // the hand rests at 160-175 degrees. Lying back in the hand the hinge is level, so the open phone counted as a
  // tabletop and the in-flight board kept popping up. A real laptop / tabletop pose is well folded: enter it at 150
  // degrees or less and leave it above 160, so only a deliberate fold opens the boards.
  const wasTabletop = useRef(false);
  if (Platform.OS === 'android' && posture === 'tabletop' && knownAngle && hinge!.angle <= 190) {
    const limit = wasTabletop.current ? 160 : 150;
    if (hinge!.angle > limit) posture = width >= 600 ? 'flat' : 'standard';
  }
  wasTabletop.current = posture === 'tabletop';

  // and a short settle: a new half-open posture only counts once it has held for 400 ms (going flat or closed is at once).
  // `raw` is a const on purpose: the effect below runs after this render, and reading the reassigned `posture` there
  // saw the "not settled yet" stand-in (flat), so a book fold never settled and the journal never showed (11 Dec).
  const raw = posture;
  const [settled, setSettled] = useState<FoldablePosture>(raw);
  useEffect(() => {
    if (raw === settled) return;
    const half = raw === 'book' || raw === 'tabletop';
    if (!half) {
      setSettled(raw);
      return;
    }
    // a tabletop on Android settles over a longer moment, so passing through the pose while moving the phone doesn't count.
    // The hinge has to be still for that moment too: opening a Duo slowly passed through "tent" and flashed the flight
    // board on the way (Oliver 26 Dec: "a bit erratic"). Never longer than 3 s, for a phone in shaky hands.
    const wait = Platform.OS === 'android' && raw === 'tabletop' ? 900 : 400;
    const since = Date.now();
    const tm = setInterval(() => {
      const now = Date.now();
      if ((now - since >= wait && now - hingeMovedAt >= wait) || now - since > 3000) setSettled(raw);
    }, 100);
    return () => clearInterval(tm);
  }, [raw, settled]);
  posture = (raw === 'book' || raw === 'tabletop') && settled !== raw ? (settled === 'book' || settled === 'tabletop' ? settled : width >= 600 ? 'flat' : 'standard') : raw;

  const isTabletop = posture === 'tabletop';
  const isBook = posture === 'book';
  const isUnfolded = posture === 'flat' || posture === 'book';
  const foldGap = isTabletop || isBook ? FOLD_DIVISION_BAND : posture === 'flat' ? 16 : 0;

  return {
    hinge,
    posture,
    hingeAxis,
    gravitySource: gravityKind(),
    isTabletop,
    isBook,
    isUnfolded,
    foldGap,
    verticalBarEdge,
    safeEdges: {
      top: insets.top,
      bottom: insets.bottom,
      left: insets.left,
      right: insets.right,
    },
  };
}

/**
 * Adaptive layout hook for standard phones, iPhone Duo (outer + inner display),
 * Android foldables (Galaxy Z Fold / Pixel Fold) and iPads.
 *
 * Always read at render time: the window changes size on fold/unfold and in Split View.
 */
export function useAdaptiveLayout() {
  const { width, height } = useWindowDimensions();
  // Side-by-side split screen only on wide tablets (>= 760pt) or landscape unfolded foldables / iPhone Duo
  // (width > height && width >= 600). Open vertical (portrait) iPhone Duo stays full-width single-column
  // so cards breathe and the right pane is never crushed into a narrow sliver.
  const isSplitScreen =
    (width >= 760 && height >= 500) || (width >= 600 && height >= 500 && width > height);
  const isWideDesktop = width >= 1100;
  const gridColumns = width >= 1100 ? 3 : isSplitScreen ? 2 : 1;

  return {
    width,
    height,
    isSplitScreen,
    isWideDesktop,
    gridColumns,
    horizontalPadding: isSplitScreen ? 20 : 16,
  };
}

/**
 * Left/right safe-area padding for a screen's content. On iPhone Duo the system rail
 * (header, toolbar and tab controls) sits on the left or right edge (`verticalBarEdge`);
 * on landscape phones this keeps content clear of the notch. Zero everywhere else.
 */
export function useSideInsetStyle() {
  const r = useRailInsets();
  return { paddingLeft: r.left, paddingRight: r.right };
}

/** The safe area of a page opened over the tabs, with the room of the Android rail that stays on screen there too
 *  (components/PageRail.tsx). Not for sheets: they cover the rail. */
export function usePageInsets() {
  const insets = useSafeAreaInsets();
  const r = useRailInsets();
  return { ...insets, left: r.left, right: r.right };
}

/** Width of the floating rail on unfolded Android (the pill plus its margins). */
export const ANDROID_RAIL_WIDTH = 74;
/** the Android rail pill itself (ANDROID_RAIL_WIDTH = 10 margin + pill + 6 gap) */
/** its height: seven 48 pt buttons, the gaps, the padding and the edge (components/FloatingTabBar.tsx) */
export const ANDROID_RAIL_HEIGHT = 7 * 48 + 6 * 2 + 2 * 6 + 2;
export const ANDROID_RAIL_PILL = 58; // icons only (Oliver, 28 Dec 2026)
/** height of the floating bottom bar on a folded Android phone */
export const ANDROID_BAR_HEIGHT = 64;

/**
 * Space taken by the rail on each side of a tab screen: the iPhone Duo's system rail (safe-area
 * inset on whichever `verticalBarEdge` holds the rail), or the floating rail on unfolded Android.
 * Pages opened over the tabs have the rail too (Oliver, 28 Dec 2026: "the navigation bar has vanished from Android").
 */
export function useRailInsets(opts?: { rail?: boolean }) {
  const insets = useSafeAreaInsets();
  const { isSplitScreen } = useAdaptiveLayout();
  const androidRail = opts?.rail !== false && process.env.EXPO_OS !== 'ios' && isSplitScreen;
  return { left: insets.left + (androidRail ? ANDROID_RAIL_WIDTH : 0), right: insets.right };
}

export function useTabSideInsetStyle() {
  const r = useRailInsets();
  return { paddingLeft: r.left, paddingRight: r.right };
}

/** Folded Android: space the floating bottom bar covers, so a screen's last item can scroll clear of it. */
export function useAndroidBarSpace() {
  const insets = useSafeAreaInsets();
  const { isSplitScreen } = useAdaptiveLayout();
  return process.env.EXPO_OS !== 'ios' && !isSplitScreen ? ANDROID_BAR_HEIGHT + insets.bottom + 16 : 0;
}

/**
 * Seamless rail helper retained for compatibility.
 */
export function useBleed(opts?: { rail?: boolean }) {
  const { left: l, right: r } = useRailInsets(opts);
  return {
    l,
    r,
    root: { marginLeft: -l, marginRight: -r },
    pad: { paddingLeft: l, paddingRight: r },
    band: (h = 0) => ({ marginLeft: -l, marginRight: -r, paddingLeft: h + l, paddingRight: h + r }),
  };
}

export function formatPersonalScore(val: number | null | undefined): string {
  if (val == null || Number.isNaN(Number(val))) return '—';
  const num = Number(val);
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

export function isRatedHotel(h: { overall: number | null; scores: unknown }): boolean {
  return h.overall != null && h.scores != null;
}

export function isVisitedHotel(h: { visitedByUs?: boolean; coverageType?: string }): boolean {
  return h.visitedByUs !== false && h.coverageType !== 'Global Directory';
}

/**
 * Two columns that meet at the real fold (Oliver 21 Dec, Pixel Fold): halving the space after the side menu put the split
 * well right of the hinge, so the left column ran over it and the right one was narrower. On a book foldable the hinge
 * sits in the middle of the window, so the left column ends `gap / 2` before it and the right one starts `gap / 2` after.
 * Elsewhere (iPad, desktop, folded) it gives two equal halves. Put `ref` and `onLayout` on the row that holds both.
 */
export function useFoldColumns(gap: number, atFold = true) {
  const { hinge, isUnfolded } = useFoldablePosture();
  const { width: winW } = useWindowDimensions();
  const ref = useRef<React.ElementRef<typeof View>>(null);
  const [box, setBox] = useState({ x: 0, w: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    ref.current?.measureInWindow((x: number) => {
      const nx = Math.round(x);
      setBox((b) => (Math.abs(b.w - w) < 2 && Math.abs(b.x - nx) < 2 ? b : { x: nx, w }));
    });
  };
  const { x, w } = box;
  if (!w) return { ref, onLayout, left: 0, right: 0 };
  const half = Math.floor((w - gap) / 2);
  const hingeX = winW / 2;
  const onFold = atFold && Boolean(hinge) && isUnfolded && hingeX > x + 280 && hingeX < x + w - 280;
  const left = onFold ? Math.floor(hingeX - x - gap / 2) : half;
  return { ref, onLayout, left, right: Math.max(0, w - left - gap) };
}

/**
 * The live hinge angle, for the flight board that follows the fold: a redraw for each full degree, ten a second at most.
 * expo-hinge's own useHinge redraws on every sensor report, so the board made 100 to 190 MB a second with the phone half
 * folded and perfectly still (26 Dec 2026).
 */
export function useLiveHinge(): Hinge | null {
  const [hinge, setHinge] = useState<Hinge | null>(readHinge);
  useEffect(() => {
    let shown: Hinge | null | undefined;
    let next: Hinge | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const show = () => {
      timer = null;
      if (shown !== undefined && shown?.status === next?.status && !angleMoved(shown?.angle ?? null, next?.angle ?? null)) return;
      shown = next;
      setHinge(next);
    };
    const note = (h: Hinge | null) => {
      next = h;
      if (!timer) timer = setTimeout(show, 100);
    };
    note(readHinge());
    let sub: { remove(): void } | null = null;
    try {
      sub = addHingeListener((e) => note(e.hinge));
    } catch {
      // no hinge module: stays as it was read
    }
    return () => {
      if (timer) clearTimeout(timer);
      sub?.remove();
    };
  }, []);
  return hinge;
}

/** Held open like a book with a proper fold: 130 degrees or less, kept until past 150. A phone resting in the hand sits at
 *  160 to 175 (Oliver, 15 and 28 Dec 2026). Only draws again when the answer changes. */
export function useBookHeld(/** folded at least this far */ at = 130, /** and kept there this long (ms) */ hold = 0): boolean {
  const { isBook } = useFoldablePosture();
  const [deep, setDeep] = useState(false);
  useEffect(() => {
    if (!isBook) return;
    let since = 0;
    const read = () => {
      const a = readHinge()?.angle;
      if (typeof a !== 'number' || a <= 0) return;
      if (a > at) since = 0;
      else if (!since) since = Date.now();
      setDeep((d) => (d ? a <= 150 : since > 0 && Date.now() - since >= hold));
    };
    read();
    const tm = setInterval(read, 250);
    return () => {
      clearInterval(tm);
      setDeep(false);
    };
  }, [isBook, at, hold]);
  return isBook && deep;
}
