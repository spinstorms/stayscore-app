import { nativeApplicationVersion } from 'expo-application';
import { Ionicons } from '../lib/SystemIcon';
import * as Updates from 'expo-updates';
import { refreshLiveActivity } from '../lib/widgetSync';
import { syncTripFences } from '../lib/tripFences';
import { checkUsualTimes } from '../lib/usualTimes';
import { useStayOdds } from '../lib/store';
import { boardCovers, onBoardCovers } from '../lib/flightBoard';
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { closeTrail } from './CrashTrail';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { restartInto } from '../lib/restart';
import { t } from '../lib/i18n';

// Oliver 14 Dec: "I don't have these new designs on any of my devices" (updates go out every few minutes, so a
// 30-minute wait between checks kept phones on older versions): check each time the app comes back, at most every 2 min
const CHECK_EVERY_MS = 2 * 60 * 1000;
/** away at least this long: an update that has finished downloading is switched to straight away on return */
const AWAY_RELOAD_MS = 30 * 1000;
/** the app up to 1.9.2 can close while it restarts inside itself (1 Jan 2027, CRASH_LOG.md; seen on iPhone, and Android runs the same
    code): there the new version waits for the next
    opening, or for somebody pressing Restart. 1.9.3 has the fix in its native part */
const SAFE_RESTART = Number((nativeApplicationVersion ?? '0').split('.').reduce((n, x) => n * 100 + Number(x), 0)) >= 10903;

/**
 * StayOdds downloads design and data updates in the background. Until now they only showed after the app was
 * closed and opened again, so people saw the old look first. When a newer version has finished downloading this
 * says so, and one tap restarts straight into it. Also checks again when the app comes back to the front.
 */
export function UpdateReadyBanner() {
  const insets = useSafeAreaInsets();
  const board = useSyncExternalStore(onBoardCovers, boardCovers, boardCovers);
  const { isUpdatePending } = Updates.useUpdates();
  const [hidden, setHidden] = useState(false);
  const lastCheck = useRef(0);
  const pendingRef = useRef(false);
  pendingRef.current = isUpdatePending;

  // N97: travel-day fences (leave the airport, reach the hotel) kept up to date with the trips; builds without the
  // native part skip it
  const { hotels, tripCollections } = useStayOdds();
  const fenceKey = tripCollections.map((c) => c.id + c.hotelIds.join(',')).join('|');
  useEffect(() => {
    if (!hotels.length) return;
    void syncTripFences(hotels, tripCollections).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fenceKey, hotels.length]);

  // move a running flight Live Activity on (boarding / landed) whenever the app comes back
  useEffect(() => {
    void refreshLiveActivity();
    // far-off flights with usual times: that day's own, once they are out
    const later = setTimeout(() => void checkUsualTimes(), 8000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      void refreshLiveActivity();
      void checkUsualTimes();
    });
    return () => {
      clearTimeout(later);
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!Updates.isEnabled || __DEV__) return;
    const check = async () => {
      if (Date.now() - lastCheck.current < CHECK_EVERY_MS) return;
      lastCheck.current = Date.now();
      try {
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) await Updates.fetchUpdateAsync();
      } catch {
        // offline or the update server is busy: try again next time
      }
    };
    // the launch check already runs by itself (ON_LOAD); count it so the first resume doesn't repeat it at once
    lastCheck.current = Date.now();
    let leftAt = 0;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') leftAt = Date.now();
      if (s !== 'active') return;
      // back after a while with a newer version already downloaded: open straight into it (nothing on screen is lost
      // that the app doesn't restore, and people otherwise kept seeing the old look)
      const away = leftAt ? Date.now() - leftAt : 0;
      leftAt = 0;
      if (SAFE_RESTART && away >= AWAY_RELOAD_MS && pendingRef.current) {
        void closeTrail().then(() => restartInto(() => Updates.reloadAsync())).catch(() => undefined);
        return;
      }
      void check();
    });
    return () => sub.remove();
  }, []);

  const showing = isUpdatePending && !hidden && !board;
  useEffect(() => {
    if (!showing) return;
    const gone = setTimeout(() => setHidden(true), 10000);
    return () => clearTimeout(gone);
  }, [showing]);

  if (!Updates.isEnabled || !isUpdatePending || hidden || board) return null;
  // on the tab bar, for ten seconds: at the top it covered every page's heading and way back, higher up its buttons
  // (29 Dec 2026). Nobody misses the update: it also opens by itself next time.
  // clear of the side the Duo keeps for its camera and clock: they covered Restart while folded (23 Dec)
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: (Platform.OS === 'ios' ? Math.min(insets.bottom, 20) : insets.bottom) + 10, left: insets.left + 12, right: insets.right + 12 }]}>
      <View style={[styles.bar, Platform.OS === 'android' ? styles.android : styles.ios]} accessibilityRole="alert">
        <Ionicons name="sparkles" size={16} color="#FF8B5E" />
        <Text style={styles.text} numberOfLines={2}>
          A newer StayOdds is ready
        </Text>
        <Pressable
          onPress={() => {
            lightImpact();
            closeTrail().then(() => restartInto(() => Updates.reloadAsync())).catch(() => setHidden(true));
          }}
          style={styles.btn}
          accessibilityRole="button"
          accessibilityLabel={t('Restart StayOdds to use the new version')}
        >
          <Text style={styles.btnText}>Restart</Text>
        </Pressable>
        <Pressable onPress={() => setHidden(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Later')}>
          <Ionicons name="close" size={16} color="#C9BFB3" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', alignItems: 'center', zIndex: 1000, elevation: 1000 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 520,
    width: '100%',
    paddingLeft: 14,
    paddingRight: 12,
    paddingVertical: 9,
    backgroundColor: 'rgba(20,18,16,0.95)',
  },
  ios: { borderRadius: 18, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  android: { borderRadius: 28, elevation: 6 },
  text: { flex: 1, color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  btn: { backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 14, height: 34, justifyContent: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
});
