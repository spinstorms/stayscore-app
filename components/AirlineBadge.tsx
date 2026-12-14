import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';

/** The airline's logo on a small white plate (bundled, from Wikimedia Commons / Wikidata). Nothing when we don't have it. */
export function AirlineBadge({ carrier, height = 22 }: { carrier?: string | null; height?: number }) {
  const code = airlineCode(carrier);
  const logo = code ? AIRLINE_LOGO_ASSETS[code] : undefined;
  if (!logo) return null;
  const logoH = Math.round(height * 0.62);
  const logoW = Math.min(logoH * logo.ratio, height * 4.2);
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
