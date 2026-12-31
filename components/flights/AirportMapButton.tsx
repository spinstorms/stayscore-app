import { useRouter } from 'expo-router';
import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { useAirportMapThere } from '../../lib/airportMaps';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { TAP } from '../../lib/palette';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { PressableBounce } from '../Motion';

/**
 * Opens our map of an airport, on your gate when there is one (Oliver, 31 Dec 2026). Nothing at all for an airport without a map.
 * `terminal` ("8", "Terminal 8") matters in New York, where every terminal has its own gate 5.
 */
export function AirportMapButton({ code, gate, terminal, color, style }: { code?: string | null; gate?: string | null; terminal?: string | null; /** over a photo or a coloured box */ color?: string; style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const { isDark } = useThemeColors();
  const there = useAirportMapThere(code);
  if (!there || !code) return null;
  const at = code.trim().toUpperCase(), ink = color ?? (isDark ? TAP.dark : TAP.light);
  const words = gate && there.gates ? t('Find gate {gate}', { gate }) : t('Airport map');
  return (
    <PressableBounce
      scaleTo={0.95}
      hitSlop={6}
      onPress={() => { lightImpact(); router.push({ pathname: '/airport-map', params: { code: at, ...(gate ? { gate } : {}), ...(terminal ? { terminal } : {}) } } as never); }}
      accessibilityRole="button"
      accessibilityLabel={`${words}, ${at}`}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 }, style]}
    >
      <Ionicons name="map" size={17} color={ink} />
      <Text numberOfLines={1} style={{ color: ink, fontSize: 15, fontWeight: '800', flexShrink: 1 }}>{words}</Text>
    </PressableBounce>
  );
}
