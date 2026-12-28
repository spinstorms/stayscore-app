import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../lib/TText';
import { HotelDetailContent } from '../../components/HotelDetailContent';
import { HotelNotFound } from '../../components/HotelNotFound';
import { planeHeader, watchHeader } from '../../components/WatchHeader';
import { getHotelVideoUrl, openExternalUrl } from '../../lib/api';
import { BRAND } from '../../lib/brand';
import { useFoldablePosture } from '../../lib/layout';
import { useStayOdds } from '../../lib/store';
import { Colors, useThemeColors } from '../../lib/theme';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';

const IOS = process.env.EXPO_OS === 'ios';

export default function HotelDetailRoute() {
  const { id, when, from } = useLocalSearchParams<{ id: string; when?: string; from?: string }>();
  const { hotels, loading, pushToCompare } = useStayOdds();
  // at night the round header buttons drew dark icons on pale grey glass (QA 12 Dec 2026): a filled dark warm
  // circle with a white icon instead, and a light native Back
  const { isDark, colors } = useThemeColors();
  const barTint = isDark ? '#F5EFE6' : undefined;
  // the hotel's name is on its photo, so there is no strip with the name above it (half-folded keeps one)
  const { isTabletop } = useFoldablePosture();
  const bare = !isTabletop;
  // Back goes from a tapped photo to the wall of photos first, then out of the hotel
  const inside = React.useRef<(() => void) | null>(null);
  const onInside = React.useCallback((back: (() => void) | null) => {
    inside.current = back;
  }, []);
  // read once when the page opens: read on every render, a rotation on iPad could flip it for a moment, mount our
  // own left button and take it away again, and the native Back didn't come back (QA 12 Dec 2026, iPad 13)
  // (read in a layout effect, not during render: expo-router warns that a render-time read can be stale)
  const [canGoBack, setCanGoBack] = React.useState(true);
  React.useLayoutEffect(() => {
    setCanGoBack(router.canGoBack());
  }, []);
  const btnDark = isDark ? ({ variant: 'prominent', tintColor: '#3A302A' } as const) : null;
  // a stayodds.com link may carry the page's slug, which can differ from the id after a rename: match by id, then by
  // the name as a slug, then by the slug's start
  const slug = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const key = slug(String(id || ''));
  const hotel =
    hotels.find((h) => h.id === id) ||
    hotels.find((h) => slug(h.id) === key || slug(h.name) === key) ||
    (key.length > 6 ? hotels.find((h) => key.startsWith(slug(h.name)) || slug(h.name).startsWith(key)) : undefined);

  // never another hotel in its place: it would look as if the link was for that one
  if (!hotel && hotels.length && !loading) return <HotelNotFound asked={key} hotels={hotels} />;
  if (!hotel) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>Loading {BRAND.name} breakdown…</Text>
      </View>
    );
  }

  // Watch only where there is a film of this hotel, and it plays that one (lib/watchPlaces.ts)
  const video = getHotelVideoUrl(hotel);
  const film = video ? () => { lightImpact(); void openExternalUrl(video); } : undefined;

  return (
    <View style={styles.screen}>
      {/* At night the native Back (pushed from Explore or Home) was a pale grey "< Back" pill with dark text
          (QA 12 Dec 2026): in dark mode every route gets the same dark circle, so the native one is hidden */}
      <Stack.Screen
        options={{ title: bare ? '' : hotel.name, ...(IOS ? { headerTransparent: bare } : film ? watchHeader(isDark, film) : planeHeader(isDark)), ...(bare ? { headerStyle: { backgroundColor: IOS ? 'transparent' : colors.sand }, headerShadowVisible: false } : null), ...(barTint ? { headerTintColor: barTint } : null), ...(IOS && (isDark || bare) ? { headerBackVisible: false } : null) }}
      />
      {IOS && (isDark || bare || !canGoBack) ? (
        // Opened straight onto this page (widget, Live Activity, link) there is no native Back: this one goes Home.
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button
            icon="chevron.backward"
            {...btnDark}
            accessibilityLabel={t('Back')}
            onPress={() => (inside.current ? inside.current() : router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </Stack.Toolbar>
      ) : null}
      {IOS ? (
        // Native header action: Compare only. Save, Map and Share are the tiles under the score card, so the header
        // doesn't repeat them (QA 12 Dec 2026). On iPhone Duo this moves into the side rail with Back.
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button icon="airplane" {...btnDark} accessibilityLabel={t('Flights')} onPress={() => router.push('/flights' as never)} />
          {film ? (
            <Stack.Toolbar.Button icon="play.rectangle.fill" variant="prominent" tintColor="#DC2626" accessibilityLabel={t('Watch our stay')} onPress={film} />
          ) : null}
          <Stack.Toolbar.Button
            icon="arrow.left.arrow.right"
            {...btnDark}
            accessibilityLabel={t('Compare with another hotel')}
            onPress={() => {
              pushToCompare(hotel.id);
              router.push('/compare');
            }}
          />
        </Stack.Toolbar>
      ) : null}
      <HotelDetailContent hotel={hotel} when={typeof when === 'string' ? when : undefined} fromWidget={from === 'widget'} onInside={onInside} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bgCanvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  empty: { color: Colors.inkMuted, fontSize: 15 },
});
