import { Stack, useRouter } from 'expo-router';
import React from 'react';
import { useWindowDimensions } from 'react-native';
import { t } from '../lib/i18n';
import { routes } from '../lib/nav';

const IOS = process.env.EXPO_OS === 'ios';

/**
 * iPhone & iPhone Duo shortcut group (`Watch`, `Deals`, `Holidays`).
 *
 * On tall screens (unfolded Duo / iPad / regular portrait iPhone), all three shortcuts
 * sit cleanly in the toolbar with plenty of separation from the 5-tab rail.
 * On compact/short screens (`height < 640`, e.g. folded or half-open landscape iPhone Duo),
 * they collapse into a single compact Liquid Glass menu icon so the top toolbar capsule
 * NEVER crowds or overlaps the 5-tab NativeTabs rail.
 */
export function RailShortcuts() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  if (!IOS) return null;

  const compactRail = height < 580;

  if (compactRail) {
    return (
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel={t('Trips, Watch, Deals & Holidays')}>
          <Stack.Toolbar.MenuAction
            icon="suitcase"
            onPress={() => router.push(routes.trips() as never)}
          >
            {t('My Trips')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="play.circle"
            onPress={() => router.push(routes.watch() as never)}
          >
            {t('Watch our stays')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="tag"
            onPress={() => router.push(routes.deals() as never)}
          >
            {t('Deals')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="gift"
            onPress={() => router.push(routes.holidays() as never)}
          >
            {t('Holiday dates')}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
    );
  }

  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button
        icon="suitcase"
        accessibilityLabel={t('My Trips')}
        onPress={() => router.push(routes.trips() as never)}
      />
      <Stack.Toolbar.Button
        icon="play.circle"
        accessibilityLabel={t('Watch our stays')}
        onPress={() => router.push(routes.watch() as never)}
      />
      <Stack.Toolbar.Button
        icon="tag"
        accessibilityLabel={t('Deals')}
        onPress={() => router.push(routes.deals() as never)}
      />
      <Stack.Toolbar.Button
        icon="gift"
        accessibilityLabel={t('Holiday dates')}
        onPress={() => router.push(routes.holidays() as never)}
      />
    </Stack.Toolbar>
  );
}

export function withRailShortcuts<P extends object>(Screen: React.ComponentType<P>) {
  function WithShortcuts(props: P) {
    return (
      <>
        <RailShortcuts />
        <Screen {...props} />
      </>
    );
  }
  WithShortcuts.displayName = `WithShortcuts(${Screen.displayName || Screen.name || 'Screen'})`;
  return WithShortcuts;
}
