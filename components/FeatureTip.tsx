import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../lib/TText';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import { dkTone } from '../lib/appearance';

const PREFIX = 'stayodds_tip_v1_';
const WELCOME_SEEN_KEY = 'stayodds_welcome_tour_v1';

/** Tips shown this session, so only one appears at a time on a screen. */
let shownThisSession = new Set<string>();
const resetListeners = new Set<() => void>();

/** Brings every one-time tip back (from the Guide menu). */
export async function resetFeatureTips() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(PREFIX)));
  } catch {
    // ignore
  }
  shownThisSession = new Set();
  resetListeners.forEach((l) => l());
}

type IonName = keyof typeof Ionicons.glyphMap;

/**
 * A small one-time callout that sits next to a feature the first time someone reaches it
 * (e.g. "Import bookings is under •••"). Shown once per tip, never before the welcome tour has been seen.
 */
export function FeatureTip({
  id,
  title,
  body,
  icon = 'bulb-outline',
  pointer = 'up',
  style,
}: {
  id: string;
  title: string;
  body: string;
  icon?: IonName;
  pointer?: 'up' | 'down' | 'none';
  style?: StyleProp<ViewStyle>;
}) {
  const { isDark } = useThemeColors();
  const [show, setShow] = useState(false);
  const [gen, setGen] = useState(0);

  useEffect(() => {
    const l = () => setGen((g) => g + 1);
    resetListeners.add(l);
    return () => {
      resetListeners.delete(l);
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;
    Promise.all([AsyncStorage.getItem(PREFIX + id), AsyncStorage.getItem(WELCOME_SEEN_KEY)])
      .then(([seen, welcomed]) => {
        if (!alive || seen || !welcomed) return;
        if (shownThisSession.size >= 2 && !shownThisSession.has(id)) return; // never a wall of tips
        shownThisSession.add(id);
        setShow(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id, gen]);

  if (!show) return null;

  const dismiss = () => {
    lightImpact();
    setShow(false);
    void AsyncStorage.setItem(PREFIX + id, String(Date.now())).catch(() => undefined);
  };

  const bg = isDark ? dkTone('#2A211B') : '#FFF4EC';
  const border = isDark ? dkTone('#5A3A26') : '#F6C9AE';
  return (
    <View style={[styles.wrap, style]} accessibilityRole="alert">
      {pointer === 'up' ? <View style={[styles.arrow, styles.arrowUp, { backgroundColor: bg, borderColor: border }]} /> : null}
      <View style={[styles.card, { backgroundColor: bg, borderColor: border }]}>
        <View style={styles.icon}>
          <Ionicons name={icon} size={16} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: isDark ? '#FFFFFF' : '#1F1A16' }]}>{t(title)}</Text>
          <Text style={[styles.body, { color: isDark ? '#E7DAD0' : '#5B4E44' }]}>{t(body)}</Text>
        </View>
        <Pressable onPress={dismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Got it')} style={styles.ok}>
          <Text style={styles.okText}>{t('Got it')}</Text>
        </Pressable>
      </View>
      {pointer === 'down' ? <View style={[styles.arrow, styles.arrowDown, { backgroundColor: bg, borderColor: border }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginVertical: 6 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#E8501A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 14, fontWeight: '800' },
  body: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  ok: { backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  okText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12.5 },
  arrow: { width: 14, height: 14, transform: [{ rotate: '45deg' }], borderWidth: 1, alignSelf: 'flex-end', marginRight: 26, zIndex: 1 },
  arrowUp: { marginBottom: -8, borderRightWidth: 0, borderBottomWidth: 0 },
  arrowDown: { marginTop: -8, borderLeftWidth: 0, borderTopWidth: 0 },
});
