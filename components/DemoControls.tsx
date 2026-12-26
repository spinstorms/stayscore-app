import { router } from 'expo-router';
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { previewFlightBoard, tryBoardFeature } from '../lib/flightBoard';
import { demoFlightStageLabel, demoLiveKind, DemoKind, demoNextStage, endDemoLive, onDemoLiveChange, SHOWCASE_ID, startDemoHotelLive, startDemoLive } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { Image } from './SafeImage';
import { dkTone } from '../lib/appearance';

/**
 * Demo controls, so anyone can see how StayOdds works and tidy it away again:
 * - Demo trip (Grand Asia & Maldives, with its demo flights): hide it, or bring it back
 * - Demo flight: play it on the Lock Screen / Dynamic Island (iPhone) or as a live notification (Android), or stop it
 * Both are off until somebody asks for them (Oliver, 26 Dec 2026: "Is that my trip?"). Hiding never touches your own trips.
 */
export function DemoControls({ compact = false, onBeforeBoard }: { compact?: boolean; onBeforeBoard?: () => void }) {
  // the board is drawn at the app root, under any open Modal (the My trips sheet): close the sheet first, then open it
  const board = (open: () => void) => {
    if (!onBeforeBoard) return open();
    onBeforeBoard();
    setTimeout(open, 420);
  };
  const { colors, isDark } = useThemeColors();
  const { tripCollections, showExampleTrip, deleteTripCollection } = useStayOdds();
  const demoTrip = tripCollections.find((c) => c.id === SHOWCASE_ID);
  const [liveKind, setLiveKind] = useState<DemoKind | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const live = liveKind === 'flight';
  const hotelLive = liveKind === 'hotel';
  useEffect(() => {
    const check = () => {
      demoLiveKind().then(setLiveKind).catch(() => setLiveKind(null));
      demoFlightStageLabel().then(setStage).catch(() => setStage(null));
    };
    check();
    const off = onDemoLiveChange(check);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      off();
      sub.remove();
    };
  }, []);
  const photo = resolveHotelPhotoSource(demoTrip?.hotelIds?.[0] || 'capella-bangkok');
  const where = Platform.OS === 'ios' ? t('Lock Screen') : t('notifications');
  const card = isDark ? dkTone('#221D19') : '#FFF7F0';
  const border = isDark ? dkTone('#3A3029') : '#F2D7C3';

  const Btn = ({ label, onPress, solid, icon }: { label: string; onPress: () => void; solid?: boolean; icon: keyof typeof Ionicons.glyphMap }) => (
    <Pressable
      onPress={() => {
        lightImpact();
        onPress();
      }}
      style={[styles.btn, solid ? styles.btnSolid : { borderColor: '#E8501A' }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={15} color={solid ? '#FFFFFF' : '#E8501A'} />
      <Text style={[styles.btnText, { color: solid ? '#FFFFFF' : '#E8501A' }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.head}>
        {photo ? <Image source={photo} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker}>DEMO</Text>
          <Text style={[styles.title, { color: colors.inkPrimary }]} numberOfLines={2}>
            {t('See how StayOdds works')}
          </Text>
          {!compact ? (
            <Text style={[styles.sub, { color: colors.inkSecondary }]}>
              {t('A demo trip with flights, and a demo flight on your')} {where}. {t('Hide them any time and bring them back here.')}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.row}>
        <Text style={[styles.rowLabel, { color: colors.inkPrimary }]} numberOfLines={2}>
          {t('Demo trip')}
          {demoTrip ? ` · ${demoTrip.name}` : ''}
        </Text>
        {demoTrip ? (
          <Btn label={t('Hide')} icon="eye-off-outline" onPress={() => deleteTripCollection(SHOWCASE_ID)} />
        ) : (
          <Btn label={t('Show')} icon="eye-outline" solid onPress={showExampleTrip} />
        )}
      </View>
      {/* on a narrow screen (folded Duo) the two buttons go under the label rather than cutting it to "Demo fli…" (final QA 12 Dec) */}
      <View style={[styles.row, live ? { flexWrap: 'wrap', rowGap: 8 } : null]}>
        <Text style={[styles.rowLabel, { color: colors.inkPrimary }, live ? { flex: 0, flexGrow: 1, flexShrink: 0 } : null]} numberOfLines={1}>
          {t('Demo flight')}
          {live ? ` · ${stage ? t(stage) : t('live now')}` : ''}
        </Text>
        {live ? (
          <View style={[styles.btnPair, { marginLeft: 'auto' }]}>
            {/* N84: step the Lock Screen card, the Dynamic Island and the tent board through every stage */}
            <Btn label={t('Next stage')} icon="play-skip-forward" solid onPress={() => void demoNextStage()} />
            <Btn label={t('Stop')} icon="stop-circle-outline" onPress={() => void endDemoLive()} />
          </View>
        ) : (
          <Btn label={t('Play')} icon="airplane" solid onPress={() => void startDemoLive()} />
        )}
      </View>
      {Platform.OS !== 'web' ? (
        // the full-screen flight board (tent mode), any time, even with a real trip on the go (Oliver 11 Dec)
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.inkPrimary }]} numberOfLines={2}>
            {t('Flight board')}
          </Text>
          <Btn label={t('Preview')} icon="expand" solid onPress={() => board(previewFlightBoard)} />
        </View>
      ) : null}
      {Platform.OS !== 'web' ? (
        // the new fold and travel features, one tap each on any phone (Oliver 11 Dec: "demo buttons on the homepage")
        <View style={{ gap: 8 }}>
          <Text style={[styles.rowLabel, { color: colors.inkPrimary }]}>{t('Try the new features')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Btn label={t('Time dial')} icon="time-outline" onPress={() => board(() => tryBoardFeature('timeDial'))} />
            <Btn label={t('After landing')} icon="airplane-outline" onPress={() => board(() => tryBoardFeature('landed'))} />
            <Btn label={t('Taxi card')} icon="car-outline" onPress={() => board(() => tryBoardFeature('taxi'))} />
            <Btn label={t('Bedside clock')} icon="moon-outline" onPress={() => board(() => tryBoardFeature('bedside'))} />
            <Btn label={t('Road trip')} icon="map-outline" onPress={() => board(() => router.push('/road-trip' as never))} />
          </View>
        </View>
      ) : null}
      {Platform.OS === 'ios' ? (
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.inkPrimary }]} numberOfLines={2}>
            {t('Demo hotel check-in')}
            {hotelLive ? ` · ${t('live now')}` : ''}
          </Text>
          {hotelLive ? (
            <Btn label={t('Stop')} icon="stop-circle-outline" onPress={() => void endDemoLive()} />
          ) : (
            <Btn label={t('Play')} icon="key" solid onPress={() => void startDemoHotelLive()} />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 10, marginVertical: 10 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  photo: { width: 64, height: 64, borderRadius: 14, backgroundColor: '#E5DCD2' },
  kicker: { fontSize: 11, fontWeight: '900', letterSpacing: 1.2, color: '#E8501A' },
  title: { fontSize: 17, fontWeight: '900', marginTop: 1 },
  sub: { fontSize: 13.5, lineHeight: 19, marginTop: 3 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '800' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, height: 38 },
  btnSolid: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  btnPair: { flexDirection: 'row', gap: 8 },
  btnText: { fontSize: 14, fontWeight: '800' },
});
