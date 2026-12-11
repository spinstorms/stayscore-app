import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../lib/TText';
import { HotelDetailContent } from '../../components/HotelDetailContent';
import { BRAND } from '../../lib/brand';
import { useStayOdds } from '../../lib/store';
import { Colors } from '../../lib/theme';
import { t } from '../../lib/i18n';

const IOS = process.env.EXPO_OS === 'ios';

export default function HotelDetailRoute() {
  const { id, when } = useLocalSearchParams<{ id: string; when?: string }>();
  const { hotels, pushToCompare } = useStayOdds();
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
        // Native header action: Compare only. Save, Map and Share are the tiles under the score card, so the header
        // doesn't repeat them (QA 12 Dec 2026). On iPhone Duo this moves into the side rail with Back.
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon="arrow.left.arrow.right"
            accessibilityLabel="Compare with another hotel"
            onPress={() => {
              pushToCompare(hotel.id);
              router.push('/compare');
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
