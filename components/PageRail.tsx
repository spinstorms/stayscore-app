import { useRouter, useSegments } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useAdaptiveLayout } from '../lib/layout';
import { t } from '../lib/i18n';
import { FloatingTabBar, type FloatingTab } from './FloatingTabBar';

/** pages behind the rail's last button */
const MORE_PAGES = ['guest-insights', 'videos', 'offers', 'holiday-dates', 'by-weather', 'settings', 'settings-more', 'connect-ai'];
/** a game over the whole screen, with its own way out */
const NO_RAIL = ['higher-lower'];

/**
 * Open foldables and tablets on Android: the rail stays where it is when a page opens over the tabs. Flights, a hotel,
 * Deals and Settings used to cover it (Oliver, 28 Dec 2026: "once again, the navigation bar has vanished from Android").
 * The pages leave room for it through useRailInsets (lib/layout.ts).
 */
export function PageRail({ tabs }: { tabs: FloatingTab[] }) {
  const router = useRouter();
  const segments = useSegments() as string[];
  const { isSplitScreen } = useAdaptiveLayout();
  const first = segments[0] ?? '(tabs)';
  const inTabs = first === '(tabs)';
  // the tab underneath stays lit on a page with no button of its own
  const [tab, setTab] = useState('(trip)');
  if (inTabs && segments[1] && segments[1] !== tab) setTab(segments[1]);
  const over = first === 'flights' ? 'flights' : MORE_PAGES.includes(first) ? 'more' : 'page';
  const want = Platform.OS === 'android' && isSplitScreen && !inTabs && !NO_RAIL.includes(first);
  // going back, it stays until the page has slid away: the tabs' own rail is under that page
  const [shown, setShown] = useState<{ over: 'flights' | 'more' | 'page' } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setShown(want ? { over } : null), want ? 0 : 420);
    return () => clearTimeout(timer);
  }, [want, over]);
  if (!isSplitScreen || (!want && !shown)) return null;
  return (
    <FloatingTabBar
      state={{ index: 0, routes: [{ key: '', name: tab }] }}
      tabs={tabs.map((x) => ({ ...x, label: t(x.label) }))}
      rail
      over={want ? over : shown?.over}
      go={(href) => router.dismissTo(href as never)}
    />
  );
}
