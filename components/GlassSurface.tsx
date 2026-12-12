import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, type GlassStyle } from 'expo-glass-effect';

interface GlassSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Translucent fallback style applied on Android, older iOS, web, or when Reduce Transparency is on */
  fallbackStyle?: StyleProp<ViewStyle>;
  fallbackBackground?: string;
  fallbackBorderColor?: string;
  glassStyle?: GlassStyle;
  tintColor?: string;
  interactive?: boolean;
  colorScheme?: 'auto' | 'light' | 'dark';
}

let cachedReduceTransparency: boolean | null = null;

function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState<boolean>(cachedReduceTransparency ?? false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((val) => {
        cachedReduceTransparency = Boolean(val);
        if (active) setReduced(Boolean(val));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (val) => {
      cachedReduceTransparency = Boolean(val);
      if (active) setReduced(Boolean(val));
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

/**
 * Native iOS 26+ Liquid Glass container guarded by isGlassEffectAPIAvailable() and
 * AccessibilityInfo.isReduceTransparencyEnabled(), with clean translucent fallbacks
 * on Android, older iOS versions, and web.
 */
export function GlassSurface({
  children,
  style,
  fallbackStyle,
  fallbackBackground,
  fallbackBorderColor,
  glassStyle = 'regular',
  tintColor,
  interactive = false,
  colorScheme = 'auto',
}: GlassSurfaceProps) {
  const reduceTransparency = useReduceTransparency();
  const canUseGlass =
    Platform.OS === 'ios' &&
    !reduceTransparency &&
    typeof isGlassEffectAPIAvailable === 'function' &&
    isGlassEffectAPIAvailable();

  if (canUseGlass) {
    return (
      <GlassView
        glassEffectStyle={glassStyle}
        tintColor={tintColor}
        isInteractive={interactive}
        colorScheme={colorScheme}
        style={style}
      >
        {children}
      </GlassView>
    );
  }

  const extraFallback: ViewStyle = {
    ...(fallbackBackground ? { backgroundColor: fallbackBackground } : null),
    ...(fallbackBorderColor ? { borderColor: fallbackBorderColor, borderWidth: 1 } : null),
  };

  return <View style={[style, extraFallback, fallbackStyle]}>{children}</View>;
}
