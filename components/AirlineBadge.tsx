import React from 'react';
import { Image, StyleSheet, Text as RawText, View } from 'react-native';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';

/** The airline's logo on a small white plate (bundled, from Wikimedia Commons / Wikidata). Nothing when we don't have it, or its code with orCode. */
export function AirlineBadge({ carrier, height = 22, orCode, maxWidth }: { carrier?: string | null; height?: number; orCode?: boolean; /** the whole plate no wider than this: the logo gets smaller, not cut */ maxWidth?: number }) {
  const code = airlineCode(carrier);
  const logo = code ? AIRLINE_LOGO_ASSETS[code] : undefined;
  if (!logo) return orCode && code ? <View style={[styles.plate, { height, borderRadius: height / 2 }]}><RawText allowFontScaling={false} style={{ color: '#1B1A17', fontSize: height * 0.56, fontWeight: '800' }}>{code}</RawText></View> : null;
  const logoH = Math.round(height * 0.62);
  const logoW = Math.min(logoH * logo.ratio, height * 4.2, maxWidth ? Math.max(24, maxWidth - 20) : Infinity);
  return (
    <View style={[styles.plate, { height, borderRadius: height / 2 }]} accessibilityLabel={`Airline ${code}`}>
      <Image source={logo.src} style={{ height: logoH, width: logoW }} resizeMode="contain" />
    </View>
  );
}

export function hasAirlineLogo(code: string): boolean {
  return !!AIRLINE_LOGO_ASSETS[code];
}

const styles = StyleSheet.create({
  plate: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', paddingHorizontal: 9, alignSelf: 'flex-start', borderWidth: 1, borderColor: '#E5DCD2' },
});
