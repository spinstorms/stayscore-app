/**
 * Home Screen quick actions: press and hold the StayOdds icon (build 1.3.4+).
 *   My trip       -> Trips tab (the Trip Planner)
 *   Around me     -> Map, centred on you with the top-scoring hotels nearby
 *   Search hotels -> Explore
 *   Rate Scout    -> Home, where Rate Scout sits under the scores
 * iPhone: the items are in Info.plist (plugins/withStayOddsQuickActions.js); the StayOddsQuickActions module hands
 * the chosen one to JS, here. Android: static shortcuts open stayodds:// links that expo-router follows by itself,
 * so nothing is needed in JS there. On an older build the module is missing and this does nothing.
 */
import { routes } from './nav';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

export type QuickAction = 'trip' | 'around' | 'search' | 'scout';

/** Where each quick action goes. Android's shortcuts.xml uses the same paths as stayodds:// links. */
export function quickActionHref(action: string): string | null {
  switch (action) {
    case 'trip':
      return '/my-trips';
    case 'around':
      return `${routes.mapFromPage}?near=1&t=${Date.now()}`;
    case 'search':
      return '/explore';
    case 'scout':
      return '/';
    default:
      return null;
  }
}

type NativeQuickActions = {
  takeInitialAction?: () => string | null;
  addListener?: (event: string, cb: (e: { action?: string }) => void) => { remove: () => void };
};

let cached: NativeQuickActions | null | undefined;
let byAction = false;
/** the app was opened from the icon's menu */
export const startedByAction = () => byAction;

function mod(): NativeQuickActions | null {
  if (cached !== undefined) return cached;
  if (Platform.OS !== 'ios') return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsQuickActions') as NativeQuickActions | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

/** Mounted once from the root layout: follows the quick action the app was opened with, and any tapped later. */
export function useQuickActions(): void {
  const router = useRouter();
  useEffect(() => {
    const m = mod();
    if (!m) return;
    const go = (action?: string | null) => {
      const href = action ? quickActionHref(action) : null;
      if (!href) return;
      try {
        router.navigate(href as never);
      } catch {
        // the navigator isn't ready yet: try once more a moment later
        setTimeout(() => {
          try {
            router.navigate(href as never);
          } catch {
            // ignore
          }
        }, 600);
      }
    };
    let sub: { remove: () => void } | undefined;
    try {
      // listen first, then take the launch action, so nothing slips between the two
      sub = m.addListener?.('onQuickAction', (e) => go(e?.action));
    } catch {
      sub = undefined;
    }
    try {
      const first = m.takeInitialAction?.();
      // on a cold start let the tabs mount before moving
      if (first) {
        byAction = true;
        setTimeout(() => go(first), 350);
      }
    } catch {
      // ignore
    }
    return () => sub?.remove();
  }, [router]);
}
