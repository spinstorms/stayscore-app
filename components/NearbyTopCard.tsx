import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../lib/SystemIcon';
import { SmoothShade } from './SmoothShade';
import { Image as ExpoImage } from './SafeImage';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { PressableBounce } from './Motion';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import {
  findNearby,
  formatDistance,
  getCurrentLocation,
  getLastLocation,
  getLocationStatus,
  getNearbyAlertState,
  nearbySupported,
  requestLocation,
  setNearbyAlerts,
  type LatLng,
  type LocationStatus,
} from '../lib/nearby';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { resyncWidgetsAndWatch } from '../lib/widgetSync';
import { BrandPlate } from './BrandPlate';
import { ScoreRing } from './ScoreRing';
import { dkTone } from '../lib/appearance';

/** Home's first section: the highest-scoring hotels around you, with the score as the hero. */
/** "1.4 mi · Silom, Bangkok": never a dangling " · " when a hotel has no area saved (QA 12 Dec 2026, Duo) */
function nearMeta(km: number, h: Hotel): string {
  const place = [h.location, h.country].map((x) => String(x || '').trim()).find(Boolean) || '';
  return [formatDistance(km), place].filter(Boolean).join(' · ');
}

export function NearbyTopCard({
  hotels,
  onOpen,
  squares,
  columns = 3,
  fillWith,
  onDark = false,
  flush = false,
}: {
  hotels: Hotel[];
  onOpen: (h: Hotel) => void;
  /** show this many square photo tiles in a grid instead of the sideways row */
  squares?: number;
  columns?: number;
  /** when fewer hotels are nearby than squares, fill the rest with these (top picks) so there's no empty space */
  fillWith?: Hotel[];
  /** drawn on a dark panel (iPad Home) whatever the app theme: light text, dark cards (Oliver 4 Dec: "Top picks"
   *  and the hotel names were dark on dark on iPad in light mode) */
  onDark?: boolean;
  /** no top margin: lines up with a column beside it (iPad Score of the Day) */
  flush?: boolean;
}) {
  const [gridW, setGridW] = useState(0);
  const theme = useThemeColors();
  const isDark = theme.isDark || onDark;
  const colors = onDark ? { ...theme.colors, inkPrimary: '#F4EDE3', inkSecondary: '#C9BFB3' } : theme.colors;
  const router = useRouter();
  const [status, setStatus] = useState<LocationStatus>('notDetermined');
  const [here, setHere] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const [alerts, setAlerts] = useState<{ enabled: boolean; supported: boolean }>({ enabled: false, supported: false });
  // The full "Nearby alerts" card shows until alerts are turned on or the user taps "Not now"; after that it
  // shrinks to a bell button beside "Map".
  const [alertCardDismissed, setAlertCardDismissed] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem('stayodds_alert_card_dismissed_v1')
      .then((v) => setAlertCardDismissed(Boolean(v)))
      .catch(() => setAlertCardDismissed(false));
  }, []);
  const dismissAlertCard = () => {
    setAlertCardDismissed(true);
    void AsyncStorage.setItem('stayodds_alert_card_dismissed_v1', '1').catch(() => undefined);
  };

  const locate = useCallback(async () => {
    const loc = await getCurrentLocation();
    if (loc) {
      setHere(loc);
      // the Watch, widgets and CarPlay pick up the new nearby list
      resyncWidgetsAndWatch();
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await getLocationStatus();
      if (!alive) return;
      setStatus(s);
      const last = await getLastLocation();
      if (alive && last) setHere(last);
      if (s === 'always' || s === 'whenInUse') void locate();
      const a = await getNearbyAlertState();
      if (alive) setAlerts({ enabled: a.enabled, supported: a.supported });
    })();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        void getLocationStatus().then((s) => {
          setStatus(s);
          if (s === 'always' || s === 'whenInUse') void locate();
        });
      }
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [locate]);

  const nearby = useMemo(() => (here && hotels.length ? findNearby(hotels, here, 8) : []), [hotels, here]);

  const allow = async () => {
    lightImpact();
    setBusy(true);
    const s = await requestLocation();
    setStatus(s);
    if (s === 'always' || s === 'whenInUse') await locate();
    setBusy(false);
  };

  const toggleAlerts = async (on: boolean) => {
    lightImpact();
    if (on && Platform.OS === 'android') {
      // Google Play requires this disclosure before asking for background location
      const ok = await new Promise<boolean>((resolve) =>
        Alert.alert(
          t('Nearby alerts use your location'),
          t(
            'StayOdds collects location data to alert you when you pass a hotel scoring 85% or more, even when the app is closed or not in use. StayOdds never saves your location on its servers. On the next screens, choose "Allow all the time".'
          ),
          [
            { text: t('Not now'), style: 'cancel', onPress: () => resolve(false) },
            { text: t('Continue'), onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) }
        )
      );
      if (!ok) return;
    }
    setAlerts((a) => ({ ...a, enabled: on }));
    if (on) dismissAlertCard();
    const s = await setNearbyAlerts(on, 85);
    if (s === 'unsupported') setAlerts({ enabled: false, supported: false });
    else setStatus(s === 'always' || s === 'whenInUse' ? s : status);
    const a = await getNearbyAlertState();
    setAlerts({ enabled: a.enabled, supported: a.supported });
  };

  if (!squares && (!nearbySupported() || status === 'restricted' || status === 'unavailable')) return null;

  const cardBg = isDark ? dkTone('#221E1B') : '#FFFFFF';
  const border = isDark ? dkTone('#383029') : '#E6D6C5';

  const noLoc = !here || nearby.length === 0;
  if (noLoc && !squares) {
    if (status === 'denied') return null;
    return (
      <PressableBounce scaleTo={0.97} wrapStyle={{ marginTop: 14 }}
        onPress={allow}
        style={[styles.ask, { marginTop: 0, backgroundColor: cardBg, borderColor: border }]}
        accessibilityRole="button"
        accessibilityLabel={t('Show the top-scoring hotels near me')}
      >
        <View style={styles.askIcon}>
          <Ionicons name="navigate" size={18} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.askTitle, { color: colors.inkPrimary }]}>{t('Best odds near you')}</Text>
          <Text style={[styles.askSub, { color: colors.inkSecondary }]}>
            {t('See the highest-scoring hotels around you. StayOdds never saves your location on its servers.')}
          </Text>
        </View>
        {busy ? <ActivityIndicator color="#E8501A" /> : <Ionicons name="chevron-forward" size={18} color={colors.inkSecondary} />}
      </PressableBounce>
    );
  }

  return (
    <View style={[styles.wrap, flush ? { marginTop: 0 } : null]}>
      <View style={styles.head}>
        <Ionicons name="navigate" size={15} color="#E8501A" />
        <Text style={[styles.title, { color: colors.inkPrimary, flex: 1 }]} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {noLoc ? t('Top picks') : t('Near you')}
        </Text>
        {alerts.supported && (alerts.enabled || alertCardDismissed) ? (
          <PressableBounce scaleTo={0.94}
            onPress={() => void toggleAlerts(!alerts.enabled)}
            hitSlop={8}
            accessibilityRole="switch"
            accessibilityState={{ checked: alerts.enabled }}
            accessibilityLabel={alerts.enabled ? t('Nearby alerts are on. Tap to turn off.') : t('Turn on nearby alerts')}
            style={[styles.mapLink, alerts.enabled ? { backgroundColor: '#E8501A' } : null]}
          >
            <Ionicons name={alerts.enabled ? 'notifications' : 'notifications-outline'} size={14} color={alerts.enabled ? '#FFFFFF' : '#E8501A'} />
            <Text style={[styles.mapLinkText, alerts.enabled ? { color: '#FFFFFF' } : null]}>{t('Alerts')}</Text>
          </PressableBounce>
        ) : null}
        <PressableBounce scaleTo={0.94}
          onPress={() => {
            lightImpact();
            router.navigate({ pathname: '/map', params: { near: '1', t: String(Date.now()) } } as never);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('See the hotels near me on the map')}
          style={styles.mapLink}
        >
          <Ionicons name="map-outline" size={14} color="#E8501A" />
          <Text style={styles.mapLinkText}>{t('Map')}</Text>
        </PressableBounce>
      </View>
      {squares && noLoc && nearbySupported() && status !== 'denied' && status !== 'restricted' && status !== 'unavailable' ? (
        <PressableBounce scaleTo={0.97} wrapStyle={{ marginBottom: 8 }}
          onPress={allow}
          style={[styles.ask, { marginTop: 0, marginBottom: 0, padding: 10, backgroundColor: cardBg, borderColor: border }]}
          accessibilityRole="button"
          accessibilityLabel={t('Show the top-scoring hotels near me')}
        >
          <View style={[styles.askIcon, { width: 28, height: 28 }]}>
            <Ionicons name="navigate" size={14} color="#FFFFFF" />
          </View>
          <Text style={{ flex: 1, color: colors.inkPrimary, fontSize: 13, fontWeight: '700' }}>{t('Turn on location to see the best odds near you')}</Text>
          {busy ? <ActivityIndicator color="#E8501A" /> : <Ionicons name="chevron-forward" size={16} color={colors.inkSecondary} />}
        </PressableBounce>
      ) : null}
      {squares ? (
        (() => {
          const gap = 9;
          const size = gridW ? Math.floor((gridW - gap * (columns - 1)) / columns) : 0;
          const near = nearby.slice(0, squares).map((n) => ({ hotel: n.hotel, score: n.score, sub: nearMeta(n.distanceKm, n.hotel) }));
          const used = new Set(near.map((n) => n.hotel.id));
          const extra = (fillWith ?? [])
            .filter((h) => !used.has(h.id))
            .slice(0, Math.max(0, squares - near.length))
            .map((h) => ({ hotel: h, score: computeStayOdds(h).greatStayOdds ?? 0, sub: t('Top pick') }));
          const items = [...near, ...extra];
          return (
            <View onLayout={(e) => setGridW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
              {size
                ? items.map((n) => (
                    <PressableBounce scaleTo={0.97}
                      key={n.hotel.id}
                      onPress={() => onOpen(n.hotel)}
                      style={{ width: size }}
                      accessibilityRole="button"
                      accessibilityLabel={`${n.hotel.name}, StayOdds score ${n.score} percent, ${n.sub}`}
                    >
                      <View style={{ width: size, height: size, borderRadius: Platform.OS === 'android' ? 20 : 18, overflow: 'hidden', backgroundColor: isDark ? dkTone('#332A24') : '#F3E3D6' }}>
                        {resolveHotelPhotoSource(n.hotel.id, n.hotel.thumbnail) ? (
                          <ExpoImage source={resolveHotelPhotoSource(n.hotel.id, n.hotel.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                        ) : null}
                        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' }} pointerEvents="none">
                          <SmoothShade stops={[[0.00, 0.05], [0.33, 0.2], [0.67, 0.38], [1.00, 0.55]]} />
                        </View>
                        <Text style={{ position: 'absolute', left: 8, bottom: 5, color: '#FFFFFF', fontSize: size > 130 ? 19 : 16, fontWeight: '900' }}>{n.score}%</Text>
                        <BrandPlate brand={n.hotel.brand} hotelId={n.hotel.id} height={size > 130 ? 12 : 10} maxWidth={size * 0.55} style={{ position: 'absolute', left: 7, top: 7 }} />
                      </View>
                      <Text style={{ color: colors.inkPrimary, fontSize: 12.5, fontWeight: '800', marginTop: 5, lineHeight: 16 }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.85}>
                        {n.hotel.name}
                      </Text>
                      <Text style={{ color: colors.inkSecondary, fontSize: 11 }} numberOfLines={1}>
                        {n.sub}
                      </Text>
                    </PressableBounce>
                  ))
                : null}
            </View>
          );
        })()
      ) : Platform.OS === 'android' && !isDark ? (
        // Android light (Material You): a list with score rings
        <View style={{ gap: 8 }}>
          {nearby.slice(0, 5).map((n) => (
            <PressableBounce scaleTo={0.97}
              key={n.hotel.id}
              onPress={() => onOpen(n.hotel)}
              style={styles.listRow}
              accessibilityRole="button"
              accessibilityLabel={`${n.hotel.name}, StayOdds score ${n.score} percent, ${formatDistance(n.distanceKm)} away`}
            >
              {resolveHotelPhotoSource(n.hotel.id, n.hotel.thumbnail) ? (
                <ExpoImage
                  source={resolveHotelPhotoSource(n.hotel.id, n.hotel.thumbnail)}
                  style={styles.listImg}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : (
                <View style={[styles.listImg, { backgroundColor: '#F6E6DD' }]} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.listName} numberOfLines={1}>
                  {n.hotel.name}
                </Text>
                <Text style={styles.listMeta} numberOfLines={1}>
                  {nearMeta(n.distanceKm, n.hotel)}
                </Text>
              </View>
              <ScoreRing value={n.score} size={54} thickness={6} fill="#FFFFFF" track="#F6D9CB" color="#C2410C" label={`${n.score}`} />
            </PressableBounce>
          ))}
        </View>
      ) : (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 8 }}>
        {nearby.map((n, i) => (
          <PressableBounce scaleTo={0.97}
            key={n.hotel.id}
            onPress={() => onOpen(n.hotel)}
            style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}
            accessibilityRole="button"
            accessibilityLabel={`${n.hotel.name}, StayOdds score ${n.score} percent, ${formatDistance(n.distanceKm)} away`}
          >
            {resolveHotelPhotoSource(n.hotel.id, n.hotel.thumbnail) ? (
              <ExpoImage
                source={resolveHotelPhotoSource(n.hotel.id, n.hotel.thumbnail)}
                style={styles.img}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={[styles.img, { backgroundColor: isDark ? dkTone('#332A24') : '#F3E3D6' }]} />
            )}
            <View style={styles.scorePill}>
              <Text style={styles.score}>{n.score}%</Text>
            </View>
            {i === 0 ? (
              <View style={styles.bestTag}>
                <Text style={styles.bestTagText}>{t('Best nearby')}</Text>
              </View>
            ) : null}
            <View style={{ padding: 10 }}>
              <Text style={[styles.name, { color: colors.inkPrimary }]} numberOfLines={2}>
                {n.hotel.name}
              </Text>
              <Text style={[styles.meta, { color: colors.inkSecondary }]} numberOfLines={1}>
                {nearMeta(n.distanceKm, n.hotel)}
              </Text>
            </View>
          </PressableBounce>
        ))}
      </ScrollView>
      )}
      {alerts.supported && !alerts.enabled && !alertCardDismissed ? (
        <View style={[styles.alertRow, { backgroundColor: cardBg, borderColor: border }]}>
          <Ionicons name="notifications-outline" size={17} color="#E8501A" />
          <View style={{ flex: 1 }}>
            <Text style={[styles.alertTitle, { color: colors.inkPrimary }]}>{t('Nearby alerts')}</Text>
            <Text style={[styles.alertSub, { color: colors.inkSecondary }]}>
              {Platform.OS === 'ios'
                ? t('A heads-up when you pass a hotel scoring 85%+. Choose "Always" when asked.')
                : t('A heads-up when you pass a hotel scoring 85%+. Choose "Allow all the time" when asked.')}
            </Text>
          </View>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Switch
              value={alerts.enabled}
              onValueChange={(v) => void toggleAlerts(v)}
              trackColor={{ true: '#E8501A', false: isDark ? dkTone('#4A3F37') : '#D9CBBE' }}
              accessibilityLabel={t('Nearby alerts')}
            />
            <Pressable onPress={dismissAlertCard} hitSlop={8} accessibilityRole="button">
              <Text style={[styles.alertSub, { color: colors.inkSecondary, fontWeight: '700' }]}>{t('Not now')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 14, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 },
  title: { fontSize: 20, fontWeight: '700' },
  card: { width: 168, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  img: { width: '100%', height: 104 },
  scorePill: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#E8501A',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  score: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  bestTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  bestTagText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  name: { fontSize: 14, fontWeight: '800', lineHeight: 18 },
  meta: { fontSize: 12, marginTop: 3 },
  ask: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  askIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8501A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  askTitle: { fontSize: 16, fontWeight: '800' },
  askSub: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1.5, borderColor: '#E8501A' },
  mapLinkText: { color: '#E8501A', fontWeight: '800', fontSize: 13 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 22, padding: 10 },
  listImg: { width: 60, height: 60, borderRadius: 16 },
  listName: { fontSize: 15, fontWeight: '700', color: '#231A15' },
  listMeta: { fontSize: 12.5, color: '#6B5E57', marginTop: 2 },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, padding: 12 },
  alertTitle: { fontSize: 14, fontWeight: '800' },
  alertSub: { fontSize: 12, marginTop: 2, lineHeight: 16 },
});
