import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { aircraftMaker, aircraftShort } from '../lib/aircraft';

/* eslint-disable @typescript-eslint/no-require-imports */
const LOGOS = {
  boeing: { src: require('../assets/images/aircraft/boeing.png'), ratio: 960 / 110 },
  airbus: { src: require('../assets/images/aircraft/airbus.png'), ratio: 960 / 178 },
  embraer: { src: require('../assets/images/aircraft/embraer.png'), ratio: 960 / 162 },
};

/** "BOEING 787-9" on a small white plate: the maker's logo (Wikimedia Commons, public domain) and the model. */
export function AircraftBadge({ aircraft, height = 22 }: { aircraft?: string | null; height?: number }) {
  if (!aircraft) return null;
  const maker = aircraftMaker(aircraft);
  const logo = maker ? LOGOS[maker] : null;
  const logoH = Math.round(height * 0.5);
  return (
    <View style={[styles.plate, { height, borderRadius: height / 2 }]} accessibilityLabel={`Aircraft ${aircraft}`}>
      {logo ? <Image source={logo.src} style={{ height: logoH, width: logoH * logo.ratio }} resizeMode="contain" /> : <Text style={styles.plane}>✈</Text>}
      <Text style={[styles.model, { fontSize: Math.max(10, height * 0.5) }]} numberOfLines={1}>
        {aircraftShort(aircraft)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF', paddingHorizontal: 9, alignSelf: 'flex-start', borderWidth: 1, borderColor: '#E5DCD2' },
  plane: { fontSize: 11, color: '#1B2A42' },
  model: { fontWeight: '900', color: '#1B2A42' },
});
