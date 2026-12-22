import { Ionicons } from '../../lib/SystemIcon';
import React from 'react';
import { Pressable, View } from 'react-native';
import { PressableBounce } from '../Motion';
import { Text } from '../../lib/TText';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import type { TripCardColors } from './tripCardColors';

/**
 * The trip card's one row of actions: Add (hotel, flight, bookings), Fly My Trip, Plan together, Share and ⋯ for
 * everything else. On a small screen (folded Duo, a phone on its side) Plan together and Share move into ⋯.
 */
export function TripActions({
  c,
  compact,
  touring,
  canFly,
  canShare,
  onAdd,
  onFly,
  onTogether,
  onShare,
  onMore,
}: {
  c: TripCardColors;
  compact: boolean;
  touring: boolean;
  canFly: boolean;
  canShare: boolean;
  onAdd: () => void;
  onFly: () => void;
  onTogether: () => void;
  onShare: () => void;
  onMore: () => void;
}) {
  const h = compact ? 40 : 44;
  // the row measures itself: on a narrow side panel (iPad 11 upright, 350 pt) Add with its word and Fly My Trip
  // squeezed each other and ⋯ went off the card's edge (QA 12 Dec 2026), so there Add becomes a round + button
  const [rowW, setRowW] = React.useState(0);
  const roundAdd = compact || (rowW > 0 && rowW < 330);
  const tap = (fn: () => void) => () => {
    lightImpact();
    fn();
  };
  const round = { width: h, height: h, borderRadius: 14, borderWidth: 1, borderColor: c.btnBorder, backgroundColor: c.btnBg, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View onLayout={(e) => setRowW(Math.round(e.nativeEvent.layout.width))} style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 8 : 10 }}>
      {roundAdd ? (
        <PressableBounce scaleTo={0.94} onPress={tap(onAdd)} accessibilityRole="button" accessibilityLabel={t('Add')} style={[round, { backgroundColor: c.orange, borderColor: c.orange }]}>
          <Ionicons name="add" size={22} color="#FFFFFF" />
        </PressableBounce>
      ) : (
        <PressableBounce scaleTo={0.95} wrapStyle={{ flex: 1 }}
          onPress={tap(onAdd)}
          accessibilityRole="button"
          accessibilityLabel={t('Add')}
          style={{ flex: 1, height: h, borderRadius: 14, backgroundColor: c.orange, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
        >
          <Ionicons name="add" size={19} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
            {t('Add')}
          </Text>
        </PressableBounce>
      )}
      {canFly ? (
        <PressableBounce scaleTo={0.95} wrapStyle={{ flex: roundAdd ? 1 : 1.6 }}
          onPress={tap(onFly)}
          accessibilityRole="button"
          accessibilityLabel={touring ? t('Stop Tour') : t('Fly My Trip')}
          style={{
            flex: roundAdd ? 1 : 1.6,
            height: h,
            borderRadius: 14,
            backgroundColor: touring ? c.orange : c.dark ? '#3A302A' : '#14202B',
            borderWidth: c.dark ? 1 : 0,
            borderColor: 'rgba(255,139,94,0.45)',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingHorizontal: 8,
          }}
        >
          <Ionicons name={touring ? 'stop' : 'airplane'} size={15} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: compact ? 14 : 15, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {touring ? t('Stop Tour') : t('Fly My Trip')}
          </Text>
        </PressableBounce>
      ) : null}
      {!compact ? (
        <>
          <PressableBounce scaleTo={0.94} onPress={tap(onTogether)} accessibilityRole="button" accessibilityLabel={t('Plan together')} style={round}>
            <Ionicons name="people" size={18} color={c.ink} />
          </PressableBounce>
          <PressableBounce scaleTo={0.94} onPress={tap(onShare)} disabled={!canShare} accessibilityRole="button" accessibilityLabel={t('Share')} style={[round, { opacity: canShare ? 1 : 0.45 }]}>
            <Ionicons name="share-outline" size={18} color={c.ink} />
          </PressableBounce>
        </>
      ) : null}
      <PressableBounce scaleTo={0.94} onPress={tap(onMore)} accessibilityRole="button" accessibilityLabel={t('More')} style={round}>
        <Ionicons name="ellipsis-horizontal" size={18} color={c.ink} />
      </PressableBounce>
    </View>
  );
}
