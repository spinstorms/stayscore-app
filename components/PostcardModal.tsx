import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type ViewShot from 'react-native-view-shot';
import { dkTone } from '../lib/appearance';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { postcardTown } from '../lib/postcardSights';
import { countryName, flagForCountry, isoForCountry } from '../lib/regionFlags';
import { shareImageFile } from '../lib/shareImage';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { useSheetTop } from '../lib/useSheetTop';
import { BrandPlate } from './BrandPlate';
import { FullSizeShot } from './FullSizeShot';
import { Image } from './SafeImage';
import { Modal } from './SheetModal';

/** A postage stamp: the country's flag on white paper with a perforated edge. */
function Stamp({ flag, country, u }: { flag: string; country: string; u: number }) {
  const w = 15 * u;
  const h = 18 * u;
  const hole = 1.5 * u;
  const bumps = (n: number, along: number) => Array.from({ length: n }, (_, i) => ((i + 0.5) * along) / n - hole / 2);
  const dot = (left: number, top: number, k: string) => <View key={k} style={{ position: 'absolute', left, top, width: hole, height: hole, borderRadius: hole / 2, backgroundColor: '#FFFFFF' }} />;
  return (
    <View style={{ width: w, height: h, transform: [{ rotate: '4deg' }], shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: u, shadowOffset: { width: 0, height: 0.5 * u } }}>
      {bumps(8, w).flatMap((x, i) => [dot(x, -hole / 2, `t${i}`), dot(x, h - hole / 2, `b${i}`)])}
      {bumps(10, h).flatMap((y, i) => [dot(-hole / 2, y, `l${i}`), dot(w - hole / 2, y, `r${i}`)])}
      <View style={{ flex: 1, backgroundColor: '#FFFFFF', padding: 1.2 * u }}>
        <View style={{ flex: 1, backgroundColor: '#0B6E73', alignItems: 'center', justifyContent: 'center', gap: 0.4 * u }}>
          <Text allowFontScaling={false} style={{ fontSize: 8 * u, lineHeight: 9.6 * u }}>{flag}</Text>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontSize: 2 * u, lineHeight: 2.6 * u, fontWeight: '800', color: '#FFFFFF', paddingHorizontal: 0.6 * u }}>{country}</Text>
        </View>
      </View>
    </View>
  );
}

/** The card itself, `w` wide: the drawing in a white border, the place and hotel in our own type, the hotel's logo and a stamp. */
export function PostcardCanvas({ hotel, picture, w }: { hotel: Hotel; picture: string; w: number }) {
  const u = w / 100;
  const flag = flagForCountry(hotel.country);
  const iso = isoForCountry(hotel.country);
  const town = postcardTown(hotel.location, hotel.country);
  const name = hotel.name.split(' (')[0];
  return (
    <View style={{ width: w, height: w * 0.71, backgroundColor: '#FFFFFF', padding: 3 * u }}>
      <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#E9E4DA' }}>
        {/* Apple's drawing is square: more comes off the bottom (sand, water) than the top, or a spire loses its tip */}
        <Image source={{ uri: picture }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '20%', left: '50%' }} />
        {flag ? (
          <View style={{ position: 'absolute', right: 3 * u, top: 3 * u }}>
            <Stamp flag={flag} country={iso ? countryName(iso) : hotel.country || ''} u={u} />
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 * u, paddingTop: 2.4 * u, paddingHorizontal: 0.6 * u }}>
        <View style={{ flex: 1 }}>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontSize: 5.6 * u, lineHeight: 6.8 * u, fontWeight: '900', letterSpacing: -0.08 * u, color: '#1B1A17' }}>{town}</Text>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 2.9 * u, lineHeight: 4 * u, fontWeight: '600', color: '#4A443C' }}>{name}</Text>
        </View>
        <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={Math.round(7 * u)} maxWidth={Math.round(27 * u)} style={{ alignSelf: 'center' }} />
      </View>
    </View>
  );
}

/** After Apple's sheet: the finished postcard, to share or save, or to draw again. */
export function PostcardModal({ hotel, picture, onAgain, onClose }: { hotel: Hotel; picture: string | null; onAgain: () => void; onClose: () => void }) {
  const { isDark } = useThemeColors();
  const { width, height } = useWindowDimensions();
  const sheetTop = useSheetTop();
  const shot = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const [busy, setBusy] = useState(false);
  const c = { bg: isDark ? dkTone('#1B1815') : '#F7F0E3', ink: isDark ? '#F5F2EC' : '#1B1A17', card: isDark ? dkTone('#26211D') : '#FFFFFF', line: isDark ? dkTone('#3A322B') : '#ECE0D3' };
  const w = Math.min(width - 36, 620, Math.max(260, (height - 270) / 0.71));
  const share = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    try {
      const uri = await shot.current?.capture?.();
      if (uri) await shareImageFile(uri, { title: hotel.name, mimeType: 'image/jpeg', UTI: 'public.jpeg' });
    } catch {
      // the person can tap again
    }
    setBusy(false);
  };
  return (
    <Modal visible={!!picture} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['left', 'right', 'bottom']} mode="padding" style={[s.sheet, { backgroundColor: c.bg }, sheetTop ? { paddingTop: sheetTop } : null]}>
        <View style={s.head}>
          <Text style={[s.title, { color: c.ink }]}>{t('Your postcard')}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={onClose} style={[s.close, { backgroundColor: c.card, borderColor: c.line }]}>
            <Ionicons name="close" size={22} color={c.ink} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={s.middle}>
          {picture ? (
            <FullSizeShot shotRef={shot} dots={1920} previewW={w} style={s.card}>
              {(full) => <PostcardCanvas hotel={hotel} picture={picture} w={full} />}
            </FullSizeShot>
          ) : null}
        </ScrollView>
        <View style={s.foot}>
          <Pressable accessibilityRole="button" onPress={() => void share()} disabled={busy} style={({ pressed }) => [s.btn, { backgroundColor: '#E8501A', opacity: pressed ? 0.85 : 1 }]}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="share-outline" size={20} color="#FFFFFF" />}
            <Text style={[s.btnText, { color: '#FFFFFF' }]}>{t('Share postcard')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onAgain} style={({ pressed }) => [s.btn, { backgroundColor: c.card, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.85 : 1 }]}>
            <Ionicons name="brush-outline" size={19} color={c.ink} />
            <Text style={[s.btnText, { color: c.ink }]}>{t('Draw another')}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, paddingTop: 16 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  title: { fontSize: 24, fontWeight: '900' },
  close: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 18 },
  card: { shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  foot: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingBottom: 18, width: '100%', maxWidth: 656, alignSelf: 'center' },
  btn: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 54, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 10 },
  btnText: { fontSize: 16, fontWeight: '800', flexShrink: 1 },
});
