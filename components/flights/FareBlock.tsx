import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { MARKER } from '../../lib/affiliate';
import { fareLink, type Fares } from '../../lib/flightPriceMath';
import { lightImpact, selectionTick } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { PAGE } from '../../lib/palette';
import { monthLetter, monthLong, useGuideMoney } from '../../lib/priceYear';
import { Text } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { BoxIn, GrowFill, PressableBounce } from '../Motion';
import { NumberBlock, toneOf } from './Blocks';

/** what it costs to fly there and back: the lowest price, the one without stopping, and twelve months to tap. A month without a price has no bar and says so */
export function FareBlock({ fares, home, onSheet }: { fares: Fares; /** the home town, where the page has not named it yet */ home?: string; onSheet?: boolean }) {
  const { isDark } = useThemeColors(), c = isDark ? PAGE.dark : PAGE.light, money = useGuideMoney(), [at, setAt] = useState<string | null>(null);
  if (!money) return null;
  const i = Math.max(0, at ? fares.months.findIndex((x) => x.key === at) : fares.low), now = fares.months[i], fare = now.fare;
  const known = fares.months.filter((x) => x.fare).length;
  const top = Math.max(...fares.months.map((x) => x.fare?.[0] ?? 0)), quiet = isDark || !onSheet ? undefined : { backgroundColor: '#F0E9DC' };
  const box = toneOf('plain', isDark, onSheet), month = monthLong(now.m), other = fares.nonstop && fare && !(fare[2] === 0 && fare[0] <= fares.nonstop[0]) ? fares.nonstop : null;
  const how = !fare ? '' : fare[2] === 0 ? t('return, without stopping') : fare[2] === 1 ? t('return, one stop') : t('return, {n} stops', { n: fare[2] });
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <NumberBlock onSheet={onSheet} tone="flights" big grow={1.3} n={fare ? money(fare[0]) : t('No price yet')} word={fare ? (home ? `${t('from {place}', { place: home })}, ${how}` : how) : month} />
        {other ? <NumberBlock onSheet={onSheet} big n={money(other[0])} word={t('without stopping')} style={quiet} /> : null}
      </View>
      {/* "January costs least" with January the only month found said more than we know (2 Jan 2027): a year needs at least three */}
      {known < 3 ? null : <BoxIn style={[{ borderRadius: 22, padding: 14, paddingBottom: 9, gap: 8, backgroundColor: box.bg }, quiet]}>
        <Text style={{ fontSize: 19, lineHeight: 24, fontWeight: '900', letterSpacing: -0.4, color: box.ink }} accessibilityRole="header" maxFontSizeMultiplier={1.3}>{t('{month} costs least', { month: monthLong(fares.months[fares.low].m) })}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginHorizontal: -2 }}>
          {fares.months.map((x, k) => (
            <Pressable key={x.key} onPress={() => { selectionTick(); setAt(x.key); }} accessibilityRole="button" accessibilityState={{ selected: k === i }} accessibilityLabel={`${monthLong(x.m)}, ${x.fare ? money(x.fare[0]) : t('No price yet')}`}
              style={{ flex: 1, height: 106, alignItems: 'center', justifyContent: 'flex-end', gap: 4, paddingHorizontal: 2 }}>
              <GrowFill from="bottom" i={k} style={{ alignSelf: 'stretch', height: x.fare ? Math.max(12, Math.round((x.fare[0] / top) * 78)) : 5, borderRadius: x.fare ? 7 : 3, backgroundColor: !x.fare ? (isDark ? '#5A5048' : '#CFC3B2') : k === i ? '#E8501A' : isDark ? '#2B8C91' : '#0B6E73' }} />
              <Text style={{ fontSize: 13.5, fontWeight: k === i ? '900' : '700', color: box.ink }} maxFontSizeMultiplier={1.05}>{monthLetter(x.m)}</Text>
            </Pressable>
          ))}
        </View>
      </BoxIn>}
      {fare ? (
        <BoxIn>
        <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); void Linking.openURL(fareLink(fares, fare, MARKER)).catch(() => undefined); }} accessibilityRole="link" style={[st.button, { backgroundColor: '#E8501A' }]}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: '#FFFFFF' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.25}>{t('See flights in {month}', { month })}</Text>
        </PressableBounce>
        </BoxIn>
      ) : null}
      <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: '600', textAlign: 'center', color: c.soft }} maxFontSizeMultiplier={1.25}>{t('Lowest prices found this week, on Aviasales')}</Text>
    </View>
  );
}
const st = StyleSheet.create({ button: { minHeight: 50, borderRadius: 25, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' } });
