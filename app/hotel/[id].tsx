import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Text } from '../../lib/TText';
import { HotelDetailContent } from '../../components/HotelDetailContent';
import { BRAND } from '../../lib/brand';
import { buildSingleDeepLink } from '../../lib/propertyStatus';
import { useStayOdds } from '../../lib/store';
import { Colors } from '../../lib/theme';
import { t } from '../../lib/i18n';

const IOS = process.env.EXPO_OS === 'ios';

export default function HotelDetailRoute() {
  const { id, when } = useLocalSearchParams<{ id: string; when?: string }>();
  const { hotels, toggleShortlist, isShortlisted, pushToCompare } = useStayOdds();
  // a stayodds.com link may carry the page's slug, which can differ from the id after a rename: match by id, then by
  // the name as a slug, then by the slug's start
  const slug = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const key = slug(String(id || ''));
  const hotel =
    hotels.find((h) => h.id === id) ||
    hotels.find((h) => slug(h.id) === key || slug(h.name) === key) ||
    (key.length > 6 ? hotels.find((h) => key.startsWith(slug(h.name)) || slug(h.name).startsWith(key)) : undefined) ||
    hotels[0];

  if (!hotel) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>Loading {BRAND.name} breakdown…</Text>
      </View>
    );
  }

  const saved = isShortlisted(hotel.id);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: hotel.name }} />
      {IOS && !router.canGoBack() ? (
        // Opened straight onto this page (widget, Live Activity, link): no native Back, so add one that goes Home.
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button icon="chevron.backward" accessibilityLabel={t('Back')} onPress={() => router.replace('/')} />
        </Stack.Toolbar>
      ) : null}
      {IOS ? (
        // Native header actions. On iPhone Duo these move into the side rail with Back,
        // the same way system apps place their actions.
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={saved ? 'heart.fill' : 'heart'}
            selected={saved}
            accessibilityLabel={saved ? 'Remove from shortlist' : 'Save to shortlist'}
            onPress={() => toggleShortlist(hotel.id)}
          />
          <Stack.Toolbar.Button
            icon="arrow.left.arrow.right"
            accessibilityLabel="Compare with another hotel"
            onPress={() => {
              pushToCompare(hotel.id);
              router.push('/compare');
            }}
          />
          {typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && !(hotel.lat === 0 && hotel.lng === 0) ? (
            <Stack.Toolbar.Button
              icon="map"
              accessibilityLabel="Show on the map"
              onPress={() => router.navigate({ pathname: '/map', params: { hotel: hotel.id, t: String(Date.now()) } } as never)}
            />
          ) : null}
          <Stack.Toolbar.Button
            icon="square.and.arrow.up"
            accessibilityLabel="Share this hotel"
            onPress={() => {
              const url = buildSingleDeepLink(hotel);
              Share.share({ message: `${hotel.name} on ${BRAND.name}: ${url}`, url }).catch(() => {});
            }}
          />
        </Stack.Toolbar>
      ) : null}
      <HotelDetailContent hotel={hotel} when={typeof when === 'string' ? when : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bgCanvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  empty: { color: Colors.inkMuted, fontSize: 15 },
});
