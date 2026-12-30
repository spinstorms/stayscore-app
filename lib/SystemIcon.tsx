import React from 'react';
import { Platform, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Ionicons as Ion, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { SYSTEM_ICONS } from './systemIcons';

/**
 * Drop-in for Ionicons (Oliver 22 Dec: "material icons for everything on Android ... everything should be Apple official
 * icons"): Android draws Google's Material icon, the iPhone and iPad draw Apple's SF Symbol, and anything without a
 * match (brand logos) or a build without the SF Symbols module (before 21 Nov) keeps the Ionicon.
 */
const SF_OK = Platform.OS === 'ios' && requireOptionalNativeModule('SymbolModule') != null;
// loaded only where it exists, so older builds never touch the missing native view
const SymbolView: React.ComponentType<any> | null = SF_OK ? require('expo-symbols').SymbolView : null;

/** Google's basic set has no rain cloud (rain was a plain water drop) and its "partly sunny" is a bare cloud: the weather
 *  comes from the Material weather set, so the pictures say the same as on the iPhone (Oliver, 28 Dec 2026) */
const SKY: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = { rainy: 'weather-pouring', 'partly-sunny': 'weather-partly-cloudy', thunderstorm: 'weather-lightning-rainy' };
for (const k of Object.keys(SKY)) SKY[`${k}-outline`] = SKY[`${k}-sharp`] = SKY[k];

type Props = {
  name: keyof typeof Ion.glyphMap;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
};

/** a drawn letter on Android: a screen reader read it out before every row's name. An icon with a name of its own keeps it. */
const SILENT = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

function SystemIconBase({ name, size = 12, color, style, ...given }: Props) {
  const rest = given.accessibilityLabel ? given : { ...SILENT, ...given };
  const hit = SYSTEM_ICONS[name as string];
  if (Platform.OS === 'android' && SKY[name]) return <MaterialCommunityIcons name={SKY[name]} size={size} color={color} style={style} {...rest} />;
  if (hit && Platform.OS === 'android') return <MaterialIcons name={hit[0] as never} size={size} color={color} style={style} {...rest} />;
  if (hit && SymbolView) {
    const flat = (StyleSheet.flatten(style) || {}) as TextStyle;
    const { color: styleColor, fontSize: _f, lineHeight: _l, textAlign: _t, ...box } = flat as TextStyle & Record<string, unknown>;
    return (
      <SymbolView
        name={hit[1]}
        size={size}
        tintColor={color || (styleColor as string) || '#000'}
        resizeMode="scaleAspectFit"
        style={[{ width: size, height: size }, box as ViewStyle]}
        fallback={<Ion name={name} size={size} color={color} style={style} />}
        {...rest}
      />
    );
  }
  return <Ion name={name} size={size} color={color} style={style} {...rest} />;
}

export const Ionicons = Object.assign(React.memo(SystemIconBase), { glyphMap: Ion.glyphMap });

/**
 * The plane drawn on a route: it always points right before it is turned, so 0 degrees is flying east. Apple's symbol and the
 * Ionicon already do; Google's points up, which put every plane on Android a quarter turn out (Oliver, 26 Dec 2026).
 */
export function RoutePlane({ size, color, turn = 0 }: { size: number; color: string; /** degrees clockwise from pointing right */ turn?: number }) {
  return <Ionicons name="airplane" size={size} color={color} style={{ transform: [{ rotate: `${turn + (Platform.OS === 'android' ? 90 : 0)}deg` }] }} />;
}
