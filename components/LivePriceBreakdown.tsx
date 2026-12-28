import React from 'react';
import { fmtNum } from '../lib/format';
import { StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { t } from '../lib/i18n';
import { privateText, usePrivacyFold } from '../lib/privacyFold';
import { getCurrencySymbol, type LiveStopRate } from '../lib/tripExport';

/** Explains a live price: what it includes, what's paid at the hotel, the room, and cheaper/flexible options. */
export function LivePriceBreakdown({
  rate,
  adults,
  rangeLabel,
  dark = false,
}: {
  rate: LiveStopRate;
  adults: number;
  rangeLabel: string;
  dark?: boolean;
}) {
  const sym = getCurrencySymbol(rate.currency);
  // privacy fold: amounts masked while a foldable is partly closed
  const { hidden } = usePrivacyFold();
  const money = (n: number) => privateText(`${sym}${fmtNum(Math.round(n))}`, hidden);
  const ink = dark ? '#F5EFE8' : '#1D1916';
  const sub = dark ? '#CFC4B8' : '#5C5048';
  const lines: string[] = [];
  if (rate.payAtHotel && rate.payAtHotel > 0 && rate.prepaid != null) {
    const what = (rate.fees || []).map((f) => `${f.name.toLowerCase()} ${money(f.amount)}`).join(', ');
    lines.push(`${money(rate.prepaid)} ${t('when you book')} + ${money(rate.payAtHotel)} ${t('paid at the hotel')}${what ? ` (${what})` : ''}`);
  }
  const roomBits = [rate.room, rate.board, rate.refundable ? t('free cancellation') : t('non-refundable')].filter(Boolean);
  if (roomBits.length) lines.push(roomBits.join(' · '));
  if (!rate.refundable && rate.flexibleTotal) lines.push(`${t('Flexible (refundable) from')} ${money(rate.flexibleTotal)}`);
  if (rate.breakfastTotal && !/breakfast/i.test(rate.board || '')) lines.push(`${t('With breakfast from')} ${money(rate.breakfastTotal)}`);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.big, { color: ink }]}>
        {t('Live')} · {money(rate.total)}{' '}
        <Text style={styles.small}>
          ({rate.nights} {rate.nights === 1 ? t('night') : t('nights')} · {money(rate.perNight)}/{t('night')})
        </Text>
      </Text>
      {lines.map((l) => (
        <Text key={l} style={[styles.line, { color: sub }]}>
          {l}
        </Text>
      ))}
      <Text style={[styles.note, { color: sub }]}>
        {t('Cheapest room found for')} {adults} {adults === 1 ? t('adult') : t('adults')}, {rangeLabel}
        {rate.offers ? `, ${t('from')} ${rate.offers} ${t('offers')}` : ''}. {t('Includes taxes and fees we know of. Member rates, packages and room choice can change what you pay.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 3 },
  big: { fontSize: 16, fontWeight: '900' },
  small: { fontSize: 13, fontWeight: '700' },
  line: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  note: { fontSize: 12, lineHeight: 16, marginTop: 2 },
});
