import { useHinge, type Hinge } from 'expo-hinge';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type FoldablePosture = 'tabletop' | 'book' | 'flat' | 'closed' | 'standard';
export type VerticalBarEdge = 'left' | 'right' | null;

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

  let posture: FoldablePosture = 'standard';
  if (hinge) {
    const partial =
      hinge.status === 'partiallyOpen' ||
      (hinge.status !== 'closed' && hinge.angle >= 45 && hinge.angle <= 155);
    if (hinge.status === 'closed' || hinge.angle < 15) {
      posture = 'closed';
    } else if (partial) {
      // On book-style foldables (iPhone Duo, Galaxy Z Fold, Pixel Fold), the hinge runs
      // VERTICALLY in wide landscape/book orientation (width >= height -> book mode) and
      // HORIZONTALLY only when rotated sideways into laptop/clamshell pose (height > width -> tabletop).
      posture = height > width ? 'tabletop' : 'book';
    } else if (hinge.status === 'fullyOpen' && width >= 600) {
      posture = 'flat';
    }
  }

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
