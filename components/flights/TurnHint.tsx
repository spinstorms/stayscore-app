import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { t } from '../../lib/i18n';

const KEY = 'stayodds_globe_turn_v1', TIMES = 3;

/** "Drag to turn" over the foot of the globe for four seconds, the first three times it is opened: the globe opens near, with more of it round the side
 *  (Oliver, 2 Jan 2027: "we just need to show that it's scrollable") */
export function TurnHint({ left, bottom }: { left: number; bottom: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true, off: ReturnType<typeof setTimeout> | undefined;
    const show = setTimeout(() => {
      AsyncStorage.getItem(KEY).then((v) => {
        const n = Number(v) || 0;
        if (!live || n >= TIMES) return;
        setOn(true);
        off = setTimeout(() => setOn(false), 4000);
        AsyncStorage.setItem(KEY, String(n + 1)).catch(() => undefined);
      }).catch(() => undefined);
    }, 1200);
    return () => { live = false; clearTimeout(show); if (off) clearTimeout(off); };
  }, []);
  return on ? (
    <Animated.View entering={FadeIn.duration(250)} exiting={FadeOut.duration(400)} pointerEvents="none" style={{ position: 'absolute', left, right: 0, bottom, alignItems: 'center' }}>
      <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, borderRadius: 20, paddingHorizontal: 16, backgroundColor: 'rgba(12,20,26,0.82)' }}>
        <Ionicons name="swap-horizontal" size={19} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }} maxFontSizeMultiplier={1.25}>{t('Drag to turn')}</Text>
      </Animated.View>
    </Animated.View>
  ) : null;
}
