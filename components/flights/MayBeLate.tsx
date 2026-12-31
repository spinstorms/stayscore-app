import React from 'react';
import { View } from 'react-native';
import { FLIGHT_COLORS, VERY_LATE_MIN } from '../../lib/flightColors';
import { t } from '../../lib/i18n';
import { roughly } from '../../lib/latePlane';
import { Text } from '../../lib/TText';

/** "May leave about 40m late": worked out from the plane itself, so always "may" and "about" (Oliver, 31 Dec 2026). Amber, and red from 45 */
export function MayBeLate({ late, span }: { late: number; span: (ms: number) => string }) {
  const red = late >= VERY_LATE_MIN;
  return (
    <View style={{ alignSelf: 'stretch', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: red ? '#C0271E' : FLIGHT_COLORS.late }}>
      <Text style={{ textAlign: 'center', fontSize: 17, lineHeight: 22, fontWeight: '900', color: red ? '#FFFFFF' : '#15110F' }}>{t('May leave about {n} late', { n: span(roughly(late) * 60_000) })}</Text>
    </View>
  );
}
