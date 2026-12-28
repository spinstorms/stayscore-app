import { router } from 'expo-router';
import React from 'react';
import { Platform, Pressable, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { routes } from '../lib/nav';
import { Ionicons } from '../lib/SystemIcon';
import { FlightsRound, WatchPill } from './SimplePageBar';

const RED = '#DC2626';
const go = () => {
  lightImpact();
  router.push(routes.watch() as never);
};

const goFlights = () => {
  lightImpact();
  router.push('/flights' as never);
};
/** the plane, on every page that is not Flights itself (Oliver, 27 Dec 2026) */
const planeItem = (dark: boolean) => ({
  type: 'button' as const,
  label: '',
  accessibilityLabel: t('Flights'),
  icon: { type: 'sfSymbol' as const, name: 'airplane' as const },
  // at night the phone's own circle was pale grey: the same dark circle as Back
  ...(dark ? { variant: 'prominent' as const, tintColor: '#3A302A' } : null),
  onPress: goFlights,
});

/**
 * The Watch button in a page's own header: on Home and the main pages, and on a hotel we have a film of, where it plays
 * that film (Oliver, 28 Dec 2026: "in places which make sense and not just on every page"). lib/watchPlaces.ts has the list. iPhone and iPad: a red system button, which on the Duo moves
 * into the side rail by itself. Android: the same red pill as on the simple pages.
 */
const watchItem = (play?: () => void) => ({
  type: 'button' as const,
  label: t('Watch'),
  accessibilityLabel: t('Watch our YouTube hotel reviews'),
  icon: { type: 'sfSymbol' as const, name: 'play.rectangle.fill' as const },
  variant: 'prominent' as const,
  tintColor: RED,
  onPress: play ?? go,
});
/** `play`: this hotel's own film */
export const watchHeader = (dark: boolean, play?: () => void) =>
  Platform.OS === 'ios'
    ? { unstable_headerRightItems: () => [planeItem(dark), watchItem(play)] }
    : { headerRight: () => <View style={{ marginRight: 4, flexDirection: 'row', alignItems: 'center', gap: 8 }}><FlightsRound /><WatchPill play={play} /></View> };

/** the full pages' own: the plane (on a page opened over the tabs) and a round red Watch, with no words beside the title */
export const watchIconHeader = (dark: boolean, noPlane?: boolean) => ({
  unstable_headerRightItems: () => [...(noPlane ? [] : [planeItem(dark)]), { ...watchItem(), label: '' }],
});

/** Flights' own Quick view: Watch without the plane */
export const watchOnlyHeader =
  Platform.OS === 'ios' ? { unstable_headerRightItems: () => [watchItem()] } : { headerRight: () => <View style={{ marginRight: 4 }}><WatchPill /></View> };

/** for a page with its own Watch already: the plane alone */
export const planeHeader = (dark: boolean) =>
  Platform.OS === 'ios' ? { unstable_headerRightItems: () => [planeItem(dark)] } : { headerRight: () => <View style={{ marginRight: 4 }}><FlightsRound /></View> };

/** for Flights itself */
export const noWatchHeader = Platform.OS === 'ios' ? { unstable_headerRightItems: undefined } : { headerRight: undefined };

/** a small red round one, where there is no header to hold it (the Map, Flights on Android) */
export function WatchRound({ size = 38 }: { size?: number }) {
  return (
    <Pressable onPress={go} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Watch our YouTube hotel reviews')} style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: RED, opacity: pressed ? 0.75 : 1 })}>
      <Ionicons name="logo-youtube" size={Math.round(size * 0.52)} color="#FFFFFF" />
    </Pressable>
  );
}
