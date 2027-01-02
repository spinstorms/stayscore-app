import { Stack, useRouter } from 'expo-router';
import React from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import { routes } from '../lib/nav';
import { openGuide } from './GuideSheet';

const IOS = process.env.EXPO_OS === 'ios';

/**
 * iPhone & iPhone Duo secondary shortcut group (`Insights`, `Watch`, `Deals`, `Holidays`).
 * Primary 5 tabs in NativeTabs are now: `Home`, `Trips`, `Flights`, `Explore`, `Compare`.
 * Collapses to a single compact menu icon whenever a Duo side rail is present so active
 * Live Activities (podcasts, timers, navigation) NEVER push the two rail pills into each other.
 */
/** night circle behind toolbar icons, shared with the hotel page's Back and Explore's filter button */
export const DARK_CIRCLE = '#3A302A';

export function RailShortcuts({ onDarkBackdrop = false, back, noMap }: { onDarkBackdrop?: boolean; /** on the map itself */ noMap?: boolean; /** the way back to where this page was opened from, first in the row */ back?: () => void } = {}) {
  const router = useRouter();
  // the round glass buttons drew a dark icon on grey glass at night (QA 12 Dec 2026): icons follow Light / Dark
  const { isDark } = useThemeColors();
  // the Map tab's globe, space and satellite views stay dark in Light mode too: light icons there (QA 12 Dec, final)
  const tint = isDark || onDarkBackdrop ? '#FFFFFF' : '#1B1A17';
  // at night the glass circles stayed pale grey behind the white icon (QA 12 Dec 2026): the same dark prominent
  // circle as the hotel page's Back button
  const btn = isDark ? ({ variant: 'prominent', tintColor: DARK_CIRCLE } as const) : ({ tintColor: tint } as const);
  // the Duo's side column has no room for a fifth button above the tab bar (28 Dec 2026: Watch ran into it): with a way
  // back there, More waits on the pages one step back
  const insets = useSafeAreaInsets();
  const noMore = !!back && (insets.left > 40 || insets.right > 40);
  if (!IOS) return null;

  // One "More" button on every screen size (Oliver 19 Dec 2026, iPad / Mac: six round buttons in the top-left corner
  // "look really ugly ... we need to streamline it"). Watch and Settings also sit on Home's top right; the menu groups
  // the rest into two short sections so the corner stays one quiet glass button.
  return (
    <Stack.Toolbar placement="left" tintColor={tint}>
      {back ? <Stack.Toolbar.Button icon="chevron.backward" {...btn} iconRenderingMode="template" accessibilityLabel={t('Back')} onPress={back} /> : null}
      {noMore ? null : <Stack.Toolbar.Menu icon="square.grid.2x2" {...btn} accessibilityLabel={t('More from StayOdds')}>
        <Stack.Toolbar.Menu inline title={t('Discover')}>
          <Stack.Toolbar.MenuAction icon="globe.europe.africa" onPress={() => router.push('/airports' as never)}>
            {t('Airline routes')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="chart.bar" onPress={() => router.push(routes.insights() as never)}>
            {t('Insights')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="thermometer.sun" onPress={() => router.push('/by-weather' as never)}>
            {t('Find a place by its weather')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="play.circle" onPress={() => router.push(routes.watch() as never)}>
            {t('Watch our stays')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="tag" onPress={() => router.push(routes.deals() as never)}>
            {t('Deals')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="gift" onPress={() => router.push(routes.holidays() as never)}>
            {t('Holiday dates')}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu inline>
          {/* the Guide on every device (its only door was Home's shortcut chips, hidden on big tablets; QA 12 Dec 2026) */}
          <Stack.Toolbar.MenuAction icon="questionmark.circle" onPress={() => openGuide()}>
            {t('Guide')}
          </Stack.Toolbar.MenuAction>
          {/* Settings from every tab, not only Home's gear (Oliver 14 Dec) */}
          <Stack.Toolbar.MenuAction icon="gearshape" onPress={() => router.push('/settings' as never)}>
            {t('Settings')}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>}
      {/* the map, where Flights was: Flights is in the bar now (Oliver, 30 Dec 2026) */}
      {noMap ? null : <Stack.Toolbar.Button icon="map" {...btn} iconRenderingMode="template" accessibilityLabel={t('Map')} onPress={() => router.push('/map' as never)} />}
    </Stack.Toolbar>
  );
}

export function withRailShortcuts<P extends object>(Screen: React.ComponentType<P>, opts?: { onDarkBackdrop?: boolean }) {
  function WithShortcuts(props: P) {
    return (
      <>
        <RailShortcuts onDarkBackdrop={opts?.onDarkBackdrop} />
        <Screen {...props} />
      </>
    );
  }
  WithShortcuts.displayName = `WithShortcuts(${Screen.displayName || Screen.name || 'Screen'})`;
  return WithShortcuts;
}

/**
 * Trips screen version of the shortcut button: the button itself imports bookings (the most
 * useful action there), and the menu beside it holds trips, sharing and the other pages.
 */
export function TripsToolbar({ onCommand }: { onCommand: (c: 'import' | 'trips' | 'share' | 'weather') => void }) {
  const router = useRouter();
  const { isDark } = useThemeColors();
  const tint = isDark ? '#FFFFFF' : '#1B1A17';
  // plain buttons share one glass capsule; dark mode drew each as its own filled circle (Oliver 14 Dec: the menu,
  // Flights and weather "could be in the same bundle")
  const btn = { tintColor: tint } as const;
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // the Duo folded sideways stacks this pill and the system tab rail in one column: with both buttons they touched and
  // the tab rail ran off the bottom (Oliver 12 Dec). Short side-rail screens get the menu alone (Import is its first row)
  const oneButton = (insets.left > 40 || insets.right > 40) && height < 1000;
  if (!IOS) return null;
  return (
    <Stack.Toolbar placement="left" tintColor={tint}>
      {/* template rendering: without it the symbol kept the bar's own (light) colours and drew dark on the dark Trips
          globe, tint or not (final QA 12 Dec) */}
      {oneButton ? null : (
      <Stack.Toolbar.Button {...btn} iconRenderingMode="template"
        icon="square.and.arrow.down"
        accessibilityLabel={t('Import bookings')}
        onPress={() => onCommand('import')}
      />
      )}
      <Stack.Toolbar.Menu icon={isDark ? 'ellipsis' : 'ellipsis.circle'} {...btn} iconRenderingMode="template" accessibilityLabel={t('Trips and more')}>
        <Stack.Toolbar.MenuAction icon="square.and.arrow.down" onPress={() => onCommand('import')}>
          {t('Import bookings')}
        </Stack.Toolbar.MenuAction>
        {/* the Duo's side rail: Weather lives in the menu too, so a second Live Activity (a taller island)
            can't push this pill down into the tab bar (Oliver 15 Dec, Duo with Snell Talk and a timer running) */}
        {oneButton ? (
          <Stack.Toolbar.MenuAction icon="cloud.sun" onPress={() => onCommand('weather')}>
            {t('Weather for your trip')}
          </Stack.Toolbar.MenuAction>
        ) : null}
        <Stack.Toolbar.MenuAction icon="suitcase" onPress={() => onCommand('trips')}>
          {t('My trips · rename · new trip')}
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="thermometer.sun" onPress={() => router.push('/by-weather' as never)}>
          {t('Find a place by its weather')}
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="bed.double" onPress={() => router.push('/flights?tab=passport&hotels=1' as never)}>
          {t('Hotel passport')}
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="person.2" onPress={() => onCommand('share')}>
          {t('Plan together · sync devices')}
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.Menu inline title={t('More from StayOdds')}>
          <Stack.Toolbar.MenuAction icon="globe.europe.africa" onPress={() => router.push('/airports' as never)}>
            {t('Airline routes')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="chart.bar" onPress={() => router.push(routes.insights() as never)}>
            {t('Insights')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="play.circle" onPress={() => router.push(routes.watch() as never)}>
            {t('Watch our stays')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="tag" onPress={() => router.push(routes.deals() as never)}>
            {t('Deals')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="gift" onPress={() => router.push(routes.holidays() as never)}>
            {t('Holiday dates')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="questionmark.circle" onPress={() => openGuide()}>
            {t('Guide')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="gearshape" onPress={() => router.push('/settings' as never)}>
            {t('Settings')}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
      {/* Flights, under the three dots (Oliver 14 Dec: the little plane beside the search bar was easy to miss) */}
      {/* on the folded Duo too (Oliver 26 Dec 2026: "there should definitely be an airplane icon") */}
      <Stack.Toolbar.Button {...btn} iconRenderingMode="template" icon="airplane" accessibilityLabel={t('Flights')} onPress={() => router.push('/flights' as never)} />
      {/* the trip's weather, under Flights (Oliver 14 Dec: the card under the stops was too hidden) */}
      {oneButton ? null : <Stack.Toolbar.Button {...btn} iconRenderingMode="template" icon="cloud.sun" accessibilityLabel={t('Weather for your trip')} onPress={() => onCommand('weather')} />}
    </Stack.Toolbar>
  );
}
