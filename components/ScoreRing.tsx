import { Fonts } from '../lib/theme';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { t } from '../lib/i18n';

/**
 * A progress ring for a 0–100 score, built from two rotating half-discs (no SVG needed).
 * Used by the Android Material You (light) look.
 */
export function ScoreRing({
  value,
  size = 96,
  thickness = 9,
  color = '#C2410C',
  track = '#FFC4A8',
  fill = '#FFF8F4',
  label,
  textColor = '#7C2D12',
  caption,
}: {
  value: number | null | undefined;
  size?: number;
  thickness?: number;
  color?: string;
  track?: string;
  fill?: string;
  label?: string;
  textColor?: string;
  caption?: string;
}) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const deg = (v / 100) * 360;
  const half = size / 2;
  const right = Math.min(deg, 180);
  const left = Math.max(0, deg - 180);

  const halfDisc = (rotate: number, side: 'left' | 'right') => (
    <View
      style={[
        StyleSheet.absoluteFill,
        { overflow: 'hidden', left: side === 'right' ? half : 0, width: half },
      ]}
    >
      <View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          left: side === 'right' ? -half : 0,
          transform: [{ rotate: `${rotate}deg` }],
        }}
      >
        <View
          style={{
            position: 'absolute',
            width: half,
            height: size,
            left: side === 'right' ? 0 : half,
            backgroundColor: color,
            borderTopLeftRadius: side === 'right' ? half : 0,
            borderBottomLeftRadius: side === 'right' ? half : 0,
            borderTopRightRadius: side === 'left' ? half : 0,
            borderBottomRightRadius: side === 'left' ? half : 0,
          }}
        />
      </View>
    </View>
  );

  return (
    <View
      style={{ width: size, height: size, borderRadius: half, backgroundColor: track, overflow: 'hidden' }}
      accessibilityRole="image"
      accessibilityLabel={value != null ? `${caption ?? t('StayOdds score')} ${Math.round(v)} ${t('percent')}` : t('No score yet')}
    >
      {/* right half covers 0–180°, left half 180–360° */}
      {right > 0 ? halfDisc(right, 'right') : null}
      {left > 0 ? halfDisc(left, 'left') : null}
      <View
        style={{
          position: 'absolute',
          top: thickness,
          left: thickness,
          width: size - thickness * 2,
          height: size - thickness * 2,
          borderRadius: half - thickness,
          backgroundColor: fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: textColor, fontWeight: '900', fontFamily: Fonts.serif, fontSize: size * (Fonts.serif ? 0.3 : 0.27) }} numberOfLines={1} adjustsFontSizeToFit>
          {label ?? (value != null ? `${Math.round(v)}%` : '—')}
        </Text>
        {caption && size >= 110 ? (
          <Text style={{ color: textColor, opacity: 0.7, fontWeight: '700', fontSize: 11 }}>{caption}</Text>
        ) : null}
      </View>
    </View>
  );
}
