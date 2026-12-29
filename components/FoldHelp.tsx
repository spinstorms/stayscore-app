import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setFlightBoardOpen } from '../lib/flightBoard';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { useHingeFolded } from './BoardsJournalSwitch';
import { PressableBounce } from './Motion';

/**
 * How folding works, in three pictures (Oliver, 28 Dec 2026: "a pop-up box which pops up the first time somebody folds that,
 * and then maybe a little question mark next to it, so if somebody has any issues they can figure out how to do it").
 * By itself once, on the first fold; after that from the question mark on Flights.
 */
const listeners = new Set<() => void>();
export const openFoldHelp = () => listeners.forEach((l) => l());

const SEEN = 'stayodds_fold_help_seen_v1';
const INK = '#0F2B33';

/** the phone seen from its side: two halves and the hinge between them */
function Shape({ kind }: { kind: 'laptop' | 'tent' | 'book' }) {
  const bar = (rotate: string, x: number, y: number) => <View style={{ position: 'absolute', left: x, top: y, width: 44, height: 7, borderRadius: 4, backgroundColor: '#FFFFFF', transform: [{ rotate }] }} />;
  return (
    <View style={{ width: 84, height: 64 }}>
      {kind === 'laptop' ? <>{bar('0deg', 12, 48)}{bar('-70deg', 34, 28)}</> : kind === 'tent' ? <>{bar('-62deg', 10, 28)}{bar('62deg', 30, 28)}</> : <>{bar('40deg', 5, 30)}{bar('-40deg', 37, 30)}</>}
    </View>
  );
}

export function FoldHelp() {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const folded = useHingeFolded();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    listeners.add(on);
    return () => {
      listeners.delete(on);
    };
  }, []);
  useEffect(() => {
    if (!folded) return;
    let live = true;
    AsyncStorage.getItem(SEEN)
      .then((v) => {
        if (live && !v) setOpen(true);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [folded]);
  if (!open) return null;
  // seen once it is closed, not once it is drawn: the page can still be starting up behind it
  const close = () => {
    lightImpact();
    AsyncStorage.setItem(SEEN, '1').catch(() => undefined);
    setOpen(false);
  };
  // the outer screen on its side: everything a little smaller, so the buttons keep their margin
  const low = winH < 480;
  const ways = [
    { kind: 'laptop' as const, bg: '#0B6E73', name: t('Like a laptop'), what: t('Flights opens the flight board. Other pages split in two.') },
    { kind: 'tent' as const, bg: '#C2410C', name: t('Like a tent'), what: t('The flight board, from any page.') },
    { kind: 'book' as const, bg: '#7B2D4B', name: t('Like a book'), what: t('Trips opens your journal. Flights opens the flight board.') },
  ];
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 80, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }} accessibilityViewIsModal>
      <Pressable onPress={close} accessibilityLabel={t('Close')} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,14,16,0.6)' }} />
      <View style={{ width: '100%', maxWidth: 460, flexShrink: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: isDark ? '#26211D' : '#FFFFFF' }}>
        <ScrollView bounces={false} contentContainerStyle={{ padding: low ? 16 : 20, gap: low ? 8 : 12 }}>
          <Text style={{ fontSize: 24, lineHeight: 29, fontWeight: '900', letterSpacing: -0.4, color: isDark ? '#F5F2EC' : INK }} maxFontSizeMultiplier={1.3} accessibilityRole="header">{t('Three ways to fold')}</Text>
          {ways.map((x) => (
            <View key={x.kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: low ? 76 : 96, height: low ? 58 : 76, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: x.bg }}><View style={{ transform: [{ scale: low ? 0.8 : 1 }] }}><Shape kind={x.kind} /></View></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: isDark ? '#F5F2EC' : INK }} maxFontSizeMultiplier={1.3}>{x.name}</Text>
                <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '500', color: colors.inkSecondary }} maxFontSizeMultiplier={1.3}>{x.what}</Text>
              </View>
            </View>
          ))}
          <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '700', color: isDark ? '#F5F2EC' : INK }} maxFontSizeMultiplier={1.3}>{t('Stop about halfway and hold still for a second.')}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PressableBounce scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => { close(); setFlightBoardOpen(true); }} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 25, borderWidth: 1.5, borderColor: isDark ? '#FF8B5E' : '#C2410C', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', textAlign: 'center', color: isDark ? '#F5F2EC' : INK }} maxFontSizeMultiplier={1.2}>{t('Flight board')}</Text>
            </PressableBounce>
            <PressableBounce scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={close} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 25, backgroundColor: '#C2410C', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.2}>{t('Got it')}</Text>
            </PressableBounce>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

/** on Flights: the board by a tap, so nobody depends on the hinge, and how folding works beside it */
export function BoardByTap() {
  const { colors, isDark } = useThemeColors();
  const box = { height: 46, borderRadius: 23, backgroundColor: isDark ? '#26211D' : '#FFFFFF', borderWidth: 1.5, borderColor: isDark ? '#3A322B' : '#E4D6C6', alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingTop: 6, paddingBottom: 10 }}>
      <PressableBounce scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => { lightImpact(); setFlightBoardOpen(true); }} accessibilityRole="button" style={{ ...box, flexDirection: 'row', gap: 9 }}>
        <Ionicons name="laptop-outline" size={19} color={isDark ? '#FF8B5E' : '#C2410C'} />
        <Text style={{ fontSize: 16, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.2} numberOfLines={1}>{t('Flight board')}</Text>
      </PressableBounce>
      <PressableBounce scaleTo={0.94} onPress={() => { lightImpact(); openFoldHelp(); }} accessibilityRole="button" accessibilityLabel={t('Three ways to fold')} style={{ ...box, width: 46 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: isDark ? '#FF8B5E' : '#C2410C' }} maxFontSizeMultiplier={1.1}>?</Text>
      </PressableBounce>
    </View>
  );
}
