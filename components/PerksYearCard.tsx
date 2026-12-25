/**
 * "Perks rate or standard rate?" on the hotel page (Oliver, 25 Dec 2026): month by month, when our partner WhataHotel!'s
 * VIP perks rate beats the ordinary price for the same two nights. Tap a month to put those nights in the dates box,
 * where both live prices are checked.
 */
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { dayMonth, monthLong, monthShort, todayIso, useGuideMoney, usePriceYearFile } from '../lib/priceYear';
import { addDays, perksYear } from '../lib/priceYearMath';
import { Text } from '../lib/TText';
import type { SectionColors } from './HotelSections';

const mon = (d: string) => Number(d.slice(5, 7)) - 1;

export function PerksYearCard({ hotelId, c, onPickDates }: { hotelId: string; c: SectionColors; onPickDates: (checkin: string, checkout: string) => void }) {
  const { file } = usePriceYearFile();
  const money = useGuideMoney();
  const { fontScale } = useWindowDimensions();
  const [w, setW] = React.useState(0);
  const rows = useMemo(() => perksYear(file, hotelId, todayIso()), [file, hotelId]);
  if (!rows || !money) return null;
  const wins = rows.filter((r) => r.win === 'perks');
  const best = wins.length ? wins.reduce((a, b) => (b.diff < a.diff ? b : a)) : null;
  const gap = 8;
  const want = w >= 620 ? 6 : fontScale > 1.3 ? 2 : 3;
  const cell = w ? Math.floor((w - gap * (want - 1)) / want) : 0;
  return (
    <View style={[st.card, { backgroundColor: c.isDark ? c.card : '#FFFFFF', borderColor: c.border }]}>
      <Text style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3, color: c.ink }} accessibilityRole="header">{t('Perks rate or standard rate?')}</Text>
      <Text style={{ fontSize: 15, lineHeight: 21, marginTop: 3, color: c.sub }}>
        {wins.length ? t('The VIP perks rate was cheaper in {0} of {1} months.', { 0: wins.length, 1: rows.length }) : t('The standard rate was cheaper or the same in every month we checked.')}
        {best && wins.length > 1 ? ` ${t('Best in {0}, about {1} a night less.', { 0: monthLong(mon(best.date)), 1: money(-best.diff) })}` : ''}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, marginTop: 12 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {cell
          ? rows.map((r) => {
              const on = r.win === 'perks';
              const amount = r.win === 'same' ? t('About the same') : t(on ? '{0} less' : '{0} more', { 0: money(Math.abs(r.diff)) });
              const out = addDays(r.date, 2);
              return (
                <Pressable
                  key={r.date}
                  onPress={() => {
                    lightImpact();
                    onPickDates(r.date, out);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${monthLong(mon(r.date))}, ${t('VIP perks rate')}: ${amount}`}
                  accessibilityHint={t('See live prices for these dates')}
                  style={({ pressed }) => [st.cell, { width: cell, backgroundColor: on ? '#0B7A7A' : c.isDark ? '#352E28' : '#F7F1E7' }, pressed && { opacity: 0.7 }]}
                >
                  <Text style={{ fontSize: 15, fontWeight: '700', color: on ? '#FFFFFF' : c.ink }}>{monthShort(mon(r.date))}</Text>
                  <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: on ? '700' : '500', color: on ? '#FFFFFF' : c.sub }} numberOfLines={2}>{amount}</Text>
                </Pressable>
              );
            })
          : null}
      </View>
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.muted, marginTop: 12 }}>
        {t('A night for two, one two-night stay a month, checked {0}. A perks rate can include breakfast and hotel credit, so a little more can still be the better deal.', { 0: file?.pc ? dayMonth(file.pc) : '' })}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18, marginTop: 12 },
  cell: { borderRadius: 13, paddingVertical: 9, paddingHorizontal: 11, minHeight: 58 },
});
