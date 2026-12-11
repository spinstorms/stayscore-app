import { useHinge, type Hinge } from 'expo-hinge';
import { useEffect, useRef, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type FoldablePosture = 'tabletop' | 'book' | 'flat' | 'closed' | 'standard';
export type VerticalBarEdge = 'left' | 'right' | null;

/** Android foldables whose inner screen is landscape-first (hinge vertical when wider than tall), like the iPhone Duo. */
const ANDROID_LANDSCAPE_FIRST_FOLD =
  Platform.OS === 'android' && /^pixel fold$/i.test(String((Platform.constants as { Model?: string }).Model ?? '').trim());

/** 40pt clearance band around the horizontal/vertical fold hinge so controls never sit on the crease. */
export const FOLD_DIVISION_BAND = 40;

/**
 * Unified foldable & iPhone Duo posture hook powered by `expo-hinge` (iOS 27.1+ UIHingeInteraction
 * & Android Jetpack WindowManager FoldingFeature) + `react-native-safe-area-context`.
 */
export function useFoldablePosture(): {
  hinge: Hinge | null;
  posture: FoldablePosture;
  isTabletop: boolean;
  isBook: boolean;
  isUnfolded: boolean;
  foldGap: number;
  verticalBarEdge: VerticalBarEdge;
  safeEdges: { top: number; bottom: number; left: number; right: number };
} {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hinge: Hinge | null = useHinge();

  const verticalBarEdge: VerticalBarEdge =
    insets.left > 40 ? 'left' : insets.right > 40 ? 'right' : null;

  // Half-open needs a real fold, with a band between "fold" and "flat" so a phone held nearly flat doesn't flick
  // between layouts as the angle wobbles (Oliver 11 Dec: a tiny fold flashed the book journal on and off).
  // Enter half-open at 150 degrees or less, leave it only above 165.
  const wasPartial = useRef(false);
  const knownAngle = hinge != null && typeof hinge.angle === 'number' && hinge.angle > 0;
  let partialNow = false;
  if (hinge && hinge.status !== 'closed') {
    // The system's own status wins (a real Duo can report partiallyOpen while the angle reading lags, Oliver 11 Dec:
    // folding stopped working when only the angle was trusted). The angle band only adds a half-open reading the
    // status hasn't caught up with yet, with a little hysteresis.
    partialNow =
      hinge.status === 'partiallyOpen' ||
      (knownAngle && hinge.angle >= 45 && hinge.angle <= (wasPartial.current ? 165 : 150));
  }
  wasPartial.current = partialNow;

  let posture: FoldablePosture = 'standard';
  if (hinge) {
    const partial = partialNow;
    if (hinge.status === 'closed' || (knownAngle && hinge.angle < 15)) {
      posture = 'closed';
    } else if (partial) {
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
    const tm = setTimeout(() => setSettled(raw), 400);
    return () => clearTimeout(tm);
  }, [raw, settled]);
  posture = (raw === 'book' || raw === 'tabletop') && settled !== raw ? (settled === 'book' || settled === 'tabletop' ? settled : width >= 600 ? 'flat' : 'standard') : raw;

  const isTabletop = posture === 'tabletop';
  const isBook = posture === 'book';
  const isUnfolded = posture === 'flat' || posture === 'book';
  const foldGap = isTabletop || isBook ? FOLD_DIVISION_BAND : posture === 'flat' ? 16 : 0;

  return {
    hinge,
    posture,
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
  const insets = useSafeAreaInsets();
  return { paddingLeft: insets.left, paddingRight: insets.right };
}

/** Width of the floating rail on unfolded Android (the pill plus its margins). */
export const ANDROID_RAIL_WIDTH = 96;
/** the Android rail pill itself (ANDROID_RAIL_WIDTH = 10 margin + pill + 6 gap) */
export const ANDROID_RAIL_PILL = 80;
/** height of the floating bottom bar on a folded Android phone */
export const ANDROID_BAR_HEIGHT = 64;

/**
 * Space taken by the rail on each side of a tab screen: the iPhone Duo's system rail (safe-area
 * inset on whichever `verticalBarEdge` holds the rail), or the floating rail on unfolded Android.
 * `rail: false` for pushed screens, where Android has no rail.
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
