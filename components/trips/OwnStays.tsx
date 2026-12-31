import { Ionicons } from '../../lib/SystemIcon';
import React, { useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { askToAddHotel, removeOwnStay, type OwnStay } from '../../lib/ownStays';
import { SUBJECT } from '../../lib/palette';
import { Text } from '../../lib/TText';
import { PressableBounce } from '../Motion';
import type { TripCardColors } from './tripCardColors';
import { nightsLabel, stayRange } from './tripFormat';

export const ownStayLetter = (i: number) => String.fromCharCode(65 + (i % 26));

const onMap = (s: OwnStay) => {
  const q = encodeURIComponent([s.hotelName === 'Hotel booking' ? '' : s.hotelName, s.hotelAddress].filter(Boolean).join(', '));
  if (q) void Linking.openURL(Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`).catch(() => undefined);
};

/** Hotels booked elsewhere that StayOdds does not have: the same row as a stop, without a score. A tap finds it on the map. */
export function OwnStays({ tripId, stays, c, showToast }: { tripId: string; stays: OwnStay[]; c: TripCardColors; showToast: (msg: string) => void }) {
  const [asking, setAsking] = useState(false);
  if (!stays.length) return null;
  return (
    <View style={{ gap: 10, marginTop: 16, marginBottom: 14 }}>
      <Text style={{ color: c.ink, fontSize: 19, lineHeight: 24, fontWeight: '800' }} maxFontSizeMultiplier={1.4}>{t('Also booked')}</Text>
      {stays.map((s, i) => {
        const name = s.hotelName === 'Hotel booking' ? t('Hotel booking') : s.hotelName;
        const when = [s.checkIn && s.checkOut ? stayRange(s.checkIn, s.checkOut) : '', s.nights ? nightsLabel(s.nights) : ''].filter(Boolean).join(' · ');
        return (
          <View key={`${s.hotelName}${s.checkIn}`} style={{ borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.rowBg }}>
          <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
            <PressableBounce
              scaleTo={0.98}
              wrapStyle={{ flex: 1 }}
              onPress={() => { lightImpact(); onMap(s); }}
              accessibilityRole="button"
              accessibilityLabel={[name, when, s.bookingRef].filter(Boolean).join('. ')}
              accessibilityHint={t('Show on map')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 0 }}
            >
              <View style={{ width: 88, minHeight: 78, alignSelf: 'stretch', borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: SUBJECT.ours.bg }}>
                <Ionicons name="bed" size={34} color="#FFFFFF" />
                {/* the letter of its pin on the trip map */}
                {s.lat != null ? <Text style={{ position: 'absolute', left: 9, top: 5, color: '#FFFFFF', fontSize: 15, lineHeight: 19, fontWeight: '900' }} maxFontSizeMultiplier={1.2}>{ownStayLetter(i)}</Text> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ color: c.ink, fontSize: 17, lineHeight: 21, fontWeight: '800' }} numberOfLines={2} maxFontSizeMultiplier={1.5}>{name}</Text>
                {when ? <Text style={{ color: c.sub, fontSize: 15, lineHeight: 20, fontWeight: '500' }} maxFontSizeMultiplier={1.5}>{when}</Text> : null}
                {s.bookingRef ? <Text style={{ color: c.ink, fontSize: 15, lineHeight: 20, fontWeight: '700' }} selectable maxFontSizeMultiplier={1.5}>{s.bookingRef}</Text> : null}
              </View>
            </PressableBounce>
            <Pressable
              onPress={() => {
                lightImpact();
                Alert.alert(name, undefined, [
                  { text: t('Cancel'), style: 'cancel' },
                  { text: t('Remove'), style: 'destructive', onPress: () => void removeOwnStay(tripId, s) },
                ]);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('Remove')}
              style={({ pressed }) => ({ width: 46, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="close" size={20} color={c.muted} />
            </Pressable>
          </View>
          {s.hotelName === 'Hotel booking' ? null : s.asked ? (
            <Text style={{ color: c.sub, fontSize: 15, lineHeight: 20, fontWeight: '600', paddingHorizontal: 14, paddingBottom: 12 }} maxFontSizeMultiplier={1.5}>{t('Asked. We will look at adding it.')}</Text>
          ) : (
            <Pressable
              disabled={asking}
              onPress={async () => {
                lightImpact();
                setAsking(true);
                const ok = await askToAddHotel(tripId, s);
                setAsking(false);
                if (!ok) showToast(t('Could not send. Please try again.'));
              }}
              accessibilityRole="button"
              style={({ pressed }) => ({ marginHorizontal: 10, marginBottom: 10, minHeight: 44, borderRadius: 22, borderWidth: 1.5, borderColor: c.deep, alignItems: 'center', justifyContent: 'center', opacity: pressed || asking ? 0.6 : 1 })}
            >
              <Text style={{ color: c.deep, fontSize: 16, lineHeight: 21, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{t('Ask StayOdds to add it')}</Text>
            </Pressable>
          )}
          </View>
        );
      })}
    </View>
  );
}
