import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { t } from '../lib/i18n';
import { addDays, roundPrice, type HotelYear } from '../lib/priceYearMath';
import { Text } from '../lib/TText';
import { PressableBounce } from './Motion';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) / 2)];

/**
 * A hotel with only some weeks priced: the next twelve months, each with what we found or "Check", and a tap on any of them asks
 * for the live price (Oliver, 1 Jan 2027: "if I look at it and there's no pricing, I'm going to be like, well, that's rubbish").
 * Real prices only: a month nobody has a price for never gets one from its neighbours.
 */
export function PriceMonths({ year, today, c, money, onPickDates }: { year: HotelYear; today: string; c: { card: string; ink: string; muted: string; isDark: boolean }; money: (n: number) => string; onPickDates: (checkin: string, checkout: string) => void }) {
  const { fontScale } = useWindowDimensions();
  const per = fontScale > 1.25 ? 2 : 3;
  const y0 = Number(today.slice(0, 4)), m0 = Number(today.slice(5, 7)) - 1;
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(y0, m0 + i, 1, 12));
    const key = d.toISOString().slice(0, 7);
    const found = year.weeks.filter((w) => w.gbp != null && addDays(w.from, 2) > today && addDays(w.from, 2).slice(0, 7) === key);
    const tenth = `${key}-10` > today ? `${key}-10` : addDays(today, 7);
    const from = found.length ? addDays(found[0].from, 2) : tenth;
    return { key, name: t(MONTHS[d.getUTCMonth()]), gbp: found.length ? roundPrice(median(found.map((w) => w.gbp!))) : null, from };
  });
  const tap = c.isDark ? '#FF8B5E' : '#C2410C';
  return (
    <View style={{ borderRadius: 22, padding: 16, backgroundColor: c.card, gap: 12 }}>
      <Text style={{ fontSize: 21, lineHeight: 26, fontWeight: '900', color: c.ink }} accessibilityRole="header">{t('Prices by month')}</Text>
      <View style={{ gap: 8 }}>
        {Array.from({ length: Math.ceil(12 / per) }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
            {months.slice(r * per, r * per + per).map((m) => (
              <PressableBounce key={m.key} scaleTo={0.96} wrapStyle={{ flex: 1 }} onPress={() => onPickDates(m.from, addDays(m.from, 2))} accessibilityRole="button" accessibilityLabel={`${m.name}. ${m.gbp ? money(m.gbp) : t('Check')}`} style={{ minHeight: 68, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 10, justifyContent: 'center', backgroundColor: c.isDark ? '#3A332D' : '#F7F0E3' }}>
                <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: '700', color: c.muted }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{m.name}</Text>
                <Text style={{ fontSize: 20, lineHeight: 25, fontWeight: '900', color: m.gbp ? c.ink : tap }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{m.gbp ? money(m.gbp) : t('Check')}</Text>
              </PressableBounce>
            ))}
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 14.5, lineHeight: 20, color: c.muted }}>{t('A night for two. Tap a month for the live price.')}</Text>
    </View>
  );
}
