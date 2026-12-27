import { router } from 'expo-router';
import React from 'react';
import { Platform, Pressable, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { routes } from '../lib/nav';
import { Ionicons } from '../lib/SystemIcon';
import { WatchPill } from './SimplePageBar';

const RED = '#DC2626';
const go = () => {
  lightImpact();
  router.push(routes.watch() as never);
};

/**
 * The Watch button in a page's own header, on every page (Oliver, 27 Dec 2026: "keep the YouTube watch button on the top
 * of every page because we want people to know about that"). iPhone and iPad: a red system button, which on the Duo moves
 * into the side rail by itself. Android: the same red pill as on the simple pages.
 */
export const watchHeader =
  Platform.OS === 'ios'
    ? {
        unstable_headerRightItems: () => [
          {
            type: 'button' as const,
            label: t('Watch'),
            accessibilityLabel: t('Watch our YouTube hotel reviews'),
            icon: { type: 'sfSymbol' as const, name: 'play.rectangle.fill' as const },
            variant: 'prominent' as const,
            tintColor: RED,
            onPress: go,
          },
        ],
      }
    : { headerRight: () => <View style={{ marginRight: 4 }}><WatchPill /></View> };

/** for a page with its own Watch already */
export const noWatchHeader = Platform.OS === 'ios' ? { unstable_headerRightItems: undefined } : { headerRight: undefined };

/** a small red round one, where there is no header to hold it (the Map, Flights on Android) */
export function WatchRound({ size = 38 }: { size?: number }) {
  return (
    <Pressable onPress={go} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Watch our YouTube hotel reviews')} style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: RED, opacity: pressed ? 0.75 : 1 })}>
      <Ionicons name="logo-youtube" size={Math.round(size * 0.52)} color="#FFFFFF" />
    </Pressable>
  );
}
