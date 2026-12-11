import { Ionicons } from '@expo/vector-icons';
import { Image as ExpoImage } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { fmtKm, placesAround, whereOnTrip, type AroundPlace } from '../lib/aroundYou';
import { directionsToPlace } from '../lib/directionsSheet';
import { lightImpact } from '../lib/haptics';
import type { TripCollection } from '../lib/store';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';

/**
 * "Around you" on Home (and the tent board): only once you're at one of your trip's places. Real photos of what's
 * near you, how far, and a tap opens directions. Dark photo cards in the Live Activity style.
 */
export function AroundYouCard({
  trips,
  hotels,
  dark = false,
  height = 190,
  title,
}: {
  trips: TripCollection[];
  hotels: Hotel[];
  dark?: boolean;
  height?: number;
  title?: string;
}) {
  const [state, setState] = useState<{ place: string; list: AroundPlace[] } | null>(null);
  const tripKey = trips.map((t) => `${t.id}:${t.hotelIds.join(',')}`).join('|');
  useEffect(() => {
    let on = true;
    (async () => {
      const w = await whereOnTrip(trips, hotels, true);
      if (!w) return on && setState(null);
      const list = await placesAround(w.here);
      if (on) setState(list.length ? { place: w.stay.location || w.stay.name, list } : null);
    })().catch(() => undefined);
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey, hotels.length]);
  if (!state) return null;
  const ink = dark ? '#FFFFFF' : '#1B1A17';
  const sub = dark ? '#C9BFB3' : '#6B6257';
  const cardW = Math.round(height * 0.82);
  return (
    <View style={{ marginBottom: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="compass" size={16} color="#FFFFFF" />
        </View>
        <Text style={{ color: ink, fontSize: 20, fontWeight: '900', flex: 1 }} numberOfLines={1}>
          {title ?? `Around you in ${state.place}`}
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {state.list.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => {
              lightImpact();
              directionsToPlace(p);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${p.name}, ${fmtKm(p.km)} away. Directions`}
            style={{ width: cardW, height, borderRadius: 22, overflow: 'hidden', backgroundColor: '#2A221D' }}
          >
            <ExpoImage source={{ uri: p.photo }} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} contentFit="cover" cachePolicy="memory-disk" transition={150} />
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%', backgroundColor: 'rgba(11,10,9,0.38)' }} />
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '40%', backgroundColor: 'rgba(11,10,9,0.42)' }} />
            <View style={{ position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
              <Ionicons name="navigate" size={11} color="#FF8B5E" />
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }}>{fmtKm(p.km)}</Text>
            </View>
            <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900' }} numberOfLines={2}>{p.name}</Text>
              {p.about ? <Text style={{ color: '#E5DED6', fontSize: 12, fontWeight: '700', marginTop: 2 }} numberOfLines={2}>{p.about}</Text> : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={{ color: sub, fontSize: 11, fontWeight: '700', marginTop: 6 }}>Tap a place for directions · Photos and places from Wikipedia</Text>
    </View>
  );
}
